/**
 * Notion → Hexo 同步脚本
 *
 * 使用方法：
 *   NOTION_TOKEN=xxx NOTION_DATABASE_ID=xxx node scripts/sync-notion.js
 *
 * 功能：
 *   1. 读取 Notion 数据库中标记为 "Published" 的文章
 *   2. 下载文章中的图片，上传到 Cloudflare R2
 *   3. 生成 Hexo 格式的 Markdown 文件
 */

/**
 * 自动从项目根目录加载 .env 文件
 */
const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

const crypto = require('crypto');
const { frontmatterValue, removeStalePosts } = require('./post-files');
const { stableBlockContent, stableMarkdown, hasTemporaryNotionImages } = require('./content-fingerprint');
const { r2Config } = require('./r2-config');
const { verifyPublicImage } = require('./r2-images');

// ============================================================
// 配置 - 从环境变量读取
// ============================================================

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID;

const POSTS_DIR = path.join(__dirname, '..', 'source', '_posts');
const PRIVATE_DISTRIBUTION_SCOPE = '仅自己看';

function isPrivatePage(page) {
  return page.properties?.['分发范围']?.select?.name === PRIVATE_DISTRIBUTION_SCOPE;
}

// ============================================================
// 初始化客户端
// ============================================================

/** Notion API 调用封装 */
async function notionAPI(path, body, method) {
  const isGet = !body || Object.keys(body).length === 0;
  const options = {
    method: method || (isGet ? 'GET' : 'POST'),
    headers: {
      'Authorization': `Bearer ${NOTION_TOKEN}`,
      'Content-Type': 'application/json',
      'Notion-Version': '2022-06-28',
    },
  };
  if (!isGet) {
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`https://api.notion.com/v1${path}`, options);
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Notion API ${response.status}: ${err}`);
  }
  return response.json();
}

/** 查询数据库 */
async function queryDatabase(databaseId, filter) {
  let allResults = [];
  let cursor;
  do {
    const body = { filter };
    if (cursor) body.start_cursor = cursor;
    const data = await notionAPI(`/databases/${databaseId}/query`, body);
    allResults = allResults.concat(data.results);
    cursor = data.next_cursor;
  } while (cursor);
  return allResults;
}

/** Notion API GET 请求（带查询参数） */
async function notionGet(path, params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = `https://api.notion.com/v1${path}${query ? '?' + query : ''}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${NOTION_TOKEN}`,
      'Content-Type': 'application/json',
      'Notion-Version': '2022-06-28',
    },
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Notion API ${response.status}: ${err}`);
  }
  return response.json();
}

/** 获取某个块下的所有子块（分页） */
async function getBlockChildren(blockId) {
  let allBlocks = [];
  let cursor;
  do {
    const params = {};
    if (cursor) params.start_cursor = cursor;
    const data = await notionGet(`/blocks/${blockId}/children`, params);
    allBlocks = allBlocks.concat(data.results);
    cursor = data.next_cursor;
  } while (cursor);
  return allBlocks;
}

/** 获取页面下的所有块；表格行不会内联返回，需要单独展开 */
async function getPageBlocks(pageId) {
  const allBlocks = await getBlockChildren(pageId);
  for (const block of allBlocks) {
    if (block.type === 'table' && !Array.isArray(block.table.children)) {
      block.table.children = await getBlockChildren(block.id);
    }
  }
  return allBlocks;
}

let s3;

// ============================================================
// 工具函数
// ============================================================

/** 下载图片 */
async function downloadImage(url) {
  const https = require('https');
  const { buffer, contentType } = await new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`下载图片失败: ${res.statusCode}`));
        return;
      }
      const ct = res.headers['content-type'] || 'image/png';
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: ct }));
    }).on('error', reject);
  });

  const hash = crypto.createHash('md5').update(buffer).digest('hex');
  const ext = contentType.split('/')[1] || 'png';
  const filename = `${hash}.${ext}`;

  return { buffer, filename, contentType };
}

/** 上传到 R2 */
async function uploadToR2(buffer, filename, contentType) {
  const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
  const config = r2Config(process.env);
  s3 ||= new S3Client({ endpoint: config.endpoint, region: 'auto',
    credentials: config.credentials, forcePathStyle: true });
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const key = `${year}/${month}/${filename}`;

  await s3.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  }));

  const publicUrl = `${config.publicUrl}/${key}`;
  await verifyPublicImage(publicUrl);
  return publicUrl;
}

/** 将文件名转为合法的 Hexo slug */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'untitled';
}

/** 当 Notion 未填写 permalink 时，生成纯 ASCII 且稳定的兜底 permalink */
function generateFallbackPermalink(title, pageId) {
  const shortId = (pageId || '').replace(/-/g, '').slice(0, 6).toLowerCase() || 'post';
  const asciiSlug = (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return asciiSlug ? `${asciiSlug}-${shortId}` : `post-${shortId}`;
}

/** 获取今天的日期 */
function today() {
  return new Date().toISOString().split('T')[0];
}

/** 计算 Notion 内容哈希（用于检测变更） */
function computeContentHash(blocks) {
  const content = JSON.stringify(blocks.map(b => ({
    id: b.id,
    type: b.type,
    [b.type]: stableBlockContent(b[b.type]),
  })));
  return crypto.createHash('md5').update(content).digest('hex');
}

/** 读取本地文件中存储的 notion_hash */
function getStoredHash(slug) {
  const filepath = path.join(POSTS_DIR, `${slug}.md`);
  if (!fs.existsSync(filepath)) return null;
  const content = fs.readFileSync(filepath, 'utf-8');
  const match = content.match(/^notion_hash:\s*(.+)$/m);
  return match ? match[1].trim() : null;
}

function recordFingerprint(content, pageId, hash) {
  let updated = content.replace(/^notion_hash:[^\r\n]*$/m, `notion_hash: ${hash}`);
  if (!frontmatterValue(updated, 'notion_id')) {
    updated = updated.replace(/^notion_hash:/m, `notion_id: ${pageId}\nnotion_hash:`);
  }
  return updated;
}

// ============================================================
// Notion Block → Markdown 转换
// ============================================================

/** 表格单元格内的富文本转为一行纯文本，并转义 Markdown 表格语法 */
function tableCellText(richText = []) {
  return richText.map(t => t.plain_text).join('')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>')
    .trim();
}

/** Notion table block → GitHub Flavored Markdown 表格 */
function tableToMarkdown(table) {
  const rows = (table.children || [])
    .filter(block => block.type === 'table_row')
    .map(block => (block.table_row.cells || []).map(tableCellText));
  if (rows.length === 0) return '';
  const width = Math.max(table.table_width || 0, ...rows.map(row => row.length));
  const normalized = rows.map(row => [...row, ...Array(Math.max(0, width - row.length)).fill('')]);
  // GFM 必须有一行表头；Notion 没开表头时用空表头占位，避免丢数据。
  const header = table.has_column_header ? normalized[0] : Array(width).fill('');
  const body = table.has_column_header ? normalized.slice(1) : normalized;
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map(row => `| ${row.join(' | ')} |`),
  ].join('\n');
}

async function blocksToMarkdown(blocks, imageMap) {
  let md = '';

  for (const block of blocks) {
    switch (block.type) {
      case 'paragraph': {
        const text = block.paragraph.rich_text.map(t => t.plain_text).join('');
        md += text ? `${text}\n\n` : '\n';
        break;
      }
      case 'heading_1': {
        const text = block.heading_1.rich_text.map(t => t.plain_text).join('');
        md += `# ${text}\n\n`;
        break;
      }
      case 'heading_2': {
        const text = block.heading_2.rich_text.map(t => t.plain_text).join('');
        md += `## ${text}\n\n`;
        break;
      }
      case 'heading_3': {
        const text = block.heading_3.rich_text.map(t => t.plain_text).join('');
        md += `### ${text}\n\n`;
        break;
      }
      case 'heading_4': {
        const text = block.heading_4.rich_text.map(t => t.plain_text).join('');
        md += `#### ${text}\n\n`;
        break;
      }
      case 'bulleted_list_item': {
        const text = block.bulleted_list_item.rich_text.map(t => t.plain_text).join('');
        md += `- ${text}\n`;
        break;
      }
      case 'numbered_list_item': {
        const text = block.numbered_list_item.rich_text.map(t => t.plain_text).join('');
        md += `1. ${text}\n`;
        break;
      }
      case 'code': {
        const text = block.code.rich_text.map(t => t.plain_text).join('');
        const language = block.code.language || '';
        md += `\`\`\`${language}\n${text}\n\`\`\`\n\n`;
        break;
      }
      case 'quote': {
        const text = block.quote.rich_text.map(t => t.plain_text).join('');
        md += `> ${text}\n\n`;
        break;
      }
      case 'divider': {
        md += `---\n\n`;
        break;
      }
      case 'image': {
        // 用之前上传好的 R2 URL 替换 Notion 链接
        const blockId = block.id;
        if (imageMap[blockId]) {
          md += `![${block.image.caption?.[0]?.plain_text || ''}](${imageMap[blockId]})\n\n`;
        } else {
          if (block.image.type !== 'external') throw new Error('Notion 图片尚未成功转存 R2，拒绝保存临时链接');
          const url = block.image.external.url;
          md += `![${block.image.caption?.[0]?.plain_text || ''}](${url})\n\n`;
        }
        break;
      }
      case 'callout': {
        const text = block.callout.rich_text.map(t => t.plain_text).join('');
        md += `> 💡 ${text}\n\n`;
        break;
      }
      case 'to_do': {
        const text = block.to_do.rich_text.map(t => t.plain_text).join('');
        const checked = block.to_do.checked ? 'x' : ' ';
        md += `- [${checked}] ${text}\n`;
        break;
      }
      case 'table': {
        const table = tableToMarkdown(block.table);
        if (table) md += `${table}\n\n`;
        break;
      }
      case 'table_row': {
        // 表格行由父级 table 统一渲染，单独出现时跳过
        break;
      }
      case 'table_of_contents': {
        // 跳过目录块
        break;
      }
      default:
        // 遇到不支持的块类型，静默跳过
        console.warn(`  ⚠️  不支持的块类型: ${block.type}`);
    }
  }

  return md;
}

// ============================================================
// 处理单篇文章
// ============================================================

async function processPage(pageId, pageTitle, createdTime, blocks, contentHash, services = {}) {
  console.log(`\n📄 处理文章: ${pageTitle}`);

  // 处理图片：下载 → 上传 R2
  const imageMap = {};
  for (const block of blocks) {
    if (block.type === 'image') {
      const url = block.image.type === 'external'
        ? block.image.external.url
        : block.image.file.url;

      console.log(`  📷 下载图片: ${url.slice(0, 60)}...`);

      try {
        const { buffer, filename, contentType } = await (services.downloadImage || downloadImage)(url);
        const r2Url = await (services.uploadToR2 || uploadToR2)(buffer, filename, contentType);
        if (!r2Url.startsWith('https://') || stableMarkdown(r2Url) !== r2Url) {
          throw new Error('Invalid permanent image URL');
        }
        imageMap[block.id] = r2Url;
        console.log(`  ✅ 已上传: ${r2Url}`);
      } catch (err) {
        // Do not expose signed requests or credentials in nested SDK exceptions.
        throw new Error(`图片转存失败，文章未保存（${err.name}，HTTP ${err.$metadata?.httpStatusCode || err.statusCode || '无响应'}）`);
      }
    }
  }

  // 块转 Markdown
  const body = await blocksToMarkdown(blocks, imageMap);

  // 组装 Frontmatter
  const slug = slugify(pageTitle);
  const createdDate = createdTime ? createdTime.split('T')[0] : new Date().toISOString().split('T')[0];
  const frontmatter = `---
title: ${JSON.stringify(pageTitle)}
date: ${createdDate}
notion_id: ${pageId}
notion_hash: ${contentHash}
tags:
categories:
---

`;

  const fullMd = frontmatter + '<!-- more -->\n\n' + body;

  // 保存文件
  const filename = `${slug}.md`;
  const filepath = path.join(services.postsDir || POSTS_DIR, filename);
  fs.writeFileSync(filepath, fullMd, 'utf-8');
  console.log(`  ✅ 已保存: ${filename}`);

  return filepath;
}

// ============================================================
// 主流程
// ============================================================

async function main(services = {}) {
  const postsDir = services.postsDir || POSTS_DIR;
  const query = services.queryDatabase || queryDatabase;
  const getBlocks = services.getPageBlocks || getPageBlocks;
  const savePage = services.processPage || processPage;
  const updatePage = services.notionAPI || notionAPI;
  const readHash = services.getStoredHash || getStoredHash;
  const errors = [];
  console.log('🔄 开始同步 Notion → Hexo...\n');

  // 检查必要配置
  if (!NOTION_TOKEN || !NOTION_DATABASE_ID) {
    console.error('❌ 请设置环境变量: NOTION_TOKEN 和 NOTION_DATABASE_ID');
    process.exit(1);
  }
  if (!services.processPage) r2Config(process.env);

  // 确保 posts 目录存在
  fs.mkdirSync(postsDir, { recursive: true });

  // 查询 Notion 数据库中状态为 "完成" 的文章
  const pages = await query(NOTION_DATABASE_ID, {
    or: [
      { property: '状态', status: { equals: '完成' } },
      { property: '状态', status: { equals: '已同步' } },
    ],
  });
  if (pages.length === 0) {
    console.log('📭 没有新文章需要同步');
    return;
  }

  console.log(`📝 发现 ${pages.length} 篇文章需要检查\n`);
  const privatePages = pages.filter(isPrivatePage);
  const publishablePages = pages.filter(page => !isPrivatePage(page));
  const activeFiles = new Set(publishablePages.map(page => `${slugify(
    (page.properties['名称']?.title || []).map(part => part.plain_text).join('')
  )}.md`));

  for (const page of privatePages) {
    const title = page.properties['名称']?.title?.map(part => part.plain_text).join('') || page.id;
    const customPermalink = page.properties['permalink']?.rich_text?.map(part => part.plain_text).join('').trim();
    const removed = removeStalePosts(postsDir, {
      filename: '', pageId: page.id, permalink: customPermalink, activeFiles,
    });
    if (removed.length) {
      console.log(`  🗑️  已从本地博客移除仅自己看文章: ${removed.join(', ')}`);
    } else {
      console.log(`  ⏭️  仅自己看，跳过同步: ${title}`);
    }
  }

  for (const page of publishablePages) {
    const title = page.properties['名称']?.title?.map(part => part.plain_text).join('');
    if (!title) {
      console.log(`  ⏭️  跳过无标题页面: ${page.id}`);
      continue;
    }

    const pageStatus = page.properties['状态']?.status?.name;
    const slug = slugify(title);
    const customPermalink = page.properties['permalink']?.rich_text?.map(part => part.plain_text).join('').trim();
    const existingPath = path.join(postsDir, `${slug}.md`);
    const existing = fs.existsSync(existingPath) ? fs.readFileSync(existingPath, 'utf8') : null;
    const existingPermalink = existing ? frontmatterValue(existing, 'permalink') : '';
    const generatedPermalink = !customPermalink && (pageStatus === '完成' || !existing || Boolean(existingPermalink))
      ? generateFallbackPermalink(title, page.id)
      : '';
    const effectivePermalink = customPermalink || generatedPermalink;
    const cleanup = () => removeStalePosts(postsDir, {
      filename: `${slug}.md`, pageId: page.id, permalink: effectivePermalink, activeFiles,
    });

    // 获取内容并计算哈希
    let blocks;
    try {
      blocks = await getBlocks(page.id);
    } catch (err) {
      console.error(`  ❌ 获取内容失败: ${title} - ${err.message}`);
      errors.push(title);
      continue;
    }
    const contentHash = computeContentHash(blocks);

    // 对于"已同步"状态的文章，检查哈希是否变化
    if (pageStatus === '已同步') {
      const storedHash = readHash(slug);
      const repairImages = existing && hasTemporaryNotionImages(existing);
      const sameMetadata = !existing || (frontmatterValue(existing, 'permalink') === (effectivePermalink || '')
        && frontmatterValue(existing, 'title') === title);
      if (storedHash && storedHash === contentHash && sameMetadata && !repairImages) {
        if (existing) {
          const updated = recordFingerprint(existing, page.id, contentHash);
          if (updated !== existing) fs.writeFileSync(existingPath, updated);
          cleanup();
        }
        console.log(`  ⏭️  内容未变化，跳过: ${title}`);
        continue;
      }
      // Upgrade legacy fingerprints without rewriting unchanged image URLs or
      // resetting an already published page to pending publication.
      if (storedHash && existing && sameMetadata && !repairImages) {
        const body = existing.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
        const comparisonImages = Object.fromEntries(blocks.filter(block => block.type === 'image'
          && block.image.type === 'file').map(block => [block.id, block.image.file.url]));
        const expected = '<!-- more -->\n\n' + await blocksToMarkdown(blocks, comparisonImages);
        if (stableMarkdown(body).trim() === stableMarkdown(expected).trim()) {
          fs.writeFileSync(existingPath, recordFingerprint(existing, page.id, contentHash));
          cleanup();
          console.log(`  ⏭️  正文未变化，仅更新内容指纹: ${title}`);
          continue;
        }
      }
      if (repairImages) console.log(`  🔧 修复 Notion 临时图片链接: ${title}`);
      console.log(`  📝 内容已变化，重新同步: ${title}`);
    }

    try {
      const filepath = await savePage(page.id, title, page.created_time, blocks, contentHash);
      // 如果有 permalink（Notion 已填或兜底生成），写入 frontmatter
      if (effectivePermalink && filepath) {
        let content = fs.readFileSync(filepath, 'utf-8');
        content = content.replace(/^date:/m, `permalink: ${JSON.stringify(effectivePermalink)}\ndate:`);
        fs.writeFileSync(filepath, content, 'utf-8');
        console.log(`  🔗 已添加 permalink: ${effectivePermalink}`);
      }
      if (filepath) cleanup();
    } catch (err) {
      console.error(`  ❌ 处理失败: ${title} - ${err.message}`);
      errors.push(title);
      continue;
    }

    // 同步完成后把状态改为 "已同步"，不再重复处理；若兜底生成了 permalink，一并回写到 Notion
    try {
      const properties = {
        '状态': { status: { name: '已同步' } },
        '发布状态': { select: { name: '待发布' } },
      };
      if (generatedPermalink) {
        properties['permalink'] = {
          rich_text: [{ type: 'text', text: { content: generatedPermalink } }],
        };
      }
      await updatePage(`/pages/${page.id}`, { properties }, 'PATCH');
    } catch (err) {
      // 只是标记状态，失败了不影响文章同步结果
      console.error(`  ⚠️  状态标记失败: ${err.message}`);
      errors.push(title);
    }
  }

  if (errors.length) throw new Error(`${errors.length} 篇文章同步未完成`);
  console.log('\n✅ 已同步到仓库；线上发布结果由发布检查确认。');
}

if (require.main === module) main().catch(err => {
  console.error('❌ 同步失败:', err);
  process.exit(1);
});

module.exports = { main, computeContentHash, slugify, generateFallbackPermalink, processPage, blocksToMarkdown, isPrivatePage, PRIVATE_DISTRIBUTION_SCOPE };

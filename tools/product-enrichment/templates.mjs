#!/usr/bin/env node
/**
 * 商品详情富化模板（纯 ESM，不依赖 TS 编译）。
 *
 * 口径冻结于 .tmp/enrichment-spec.md 第 4 节：
 *   - 只取商品自有 specs / 行字段拼文案；缺失字段省略对应短语，不补造参数；
 *   - 标准值为「无」不出行；询价与非询价计价口径分别按 4.2；
 *   - disclaimer 为恒定底稿声明文案。
 *
 * 导出：
 *   - buildEnrichment(product, nowIso) → { enrichment, reason?: undefined }
 *     或 { enrichment: null, reason: 'hzn' | 'demo' | 'manual' | 'unknown-category' }
 *   - SKIP_REASONS：跳过原因常量表。
 */

/** 跳过原因常量（与规格 4.1 对齐）。 */
export const SKIP_REASONS = Object.freeze({
  HZN: 'hzn',
  DEMO: 'demo',
  MANUAL: 'manual',
  UNKNOWN_CATEGORY: 'unknown-category',
});

/** 模板版本：模板升级后据此判断是否需要重跑。 */
export const TEMPLATE_VERSION = 'v1';

/** 恒定底稿声明（规格 4.2 / 4.4）。 */
export const DISCLAIMER = '内部选品底稿，非对外报价；规格与价格以实物及对接确认为准。';

/** 六类目 useCase 定稿（规格 4.3，中性标准常识，不含品牌与宣传词）。 */
export const USE_CASES = Object.freeze({
  'eg-screw':
    '螺纹连接件，常用于机械设备、仪器仪表、家具与钢结构等场合的装配紧固；具体适配规格以实物为准。',
  'cutting-tool':
    '金属切削加工刀具，用于钻孔、铣削、车削或可转位刀片更换等工序；适用工件材料与切削参数以实物刃口规格为准。',
  'egm-screw':
    '高强度螺纹连接件，用于需要较高紧固强度的机械与装备装配；具体适配规格以实物为准。',
  'hand-tool':
    '手动装配与维修工具，用于紧固件的拧动、拆装与调校；具体规格以实物为准。',
  'expansion':
    '锚固固件，用于混凝土、砖墙、砌块等基材上的构件固定；钻孔直径与埋深以实物规格为准。',
  'auto-screw':
    '汽车专用紧固件，用于轮毂及底盘相关部位装固；具体车型与螺纹适配以实物规格为准。',
});

/** 视为缺失的占位值：禁止把「未知 / null / 无」等写进文案。 */
const EMPTY_TOKENS = new Set(['', '无', '未知', 'null', 'NULL', 'None', 'none', '—', '-', '/', 'N/A', 'n/a']);

/** 清洗字段值：去空白；占位值归一为空串。 */
function cleanValue(value) {
  if (value == null) return '';
  const text = String(value).trim();
  return EMPTY_TOKENS.has(text) ? '' : text;
}

/** 从来源 URL 解析主机名（小写）；解析失败返回空串。 */
function hostOf(sourceUrl) {
  if (!sourceUrl || typeof sourceUrl !== 'string') return '';
  try {
    return new URL(sourceUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** hznzcn.com 任意子域（www./m./图床等）均命中跳过；source_key 前缀 hzn: 同属 hzn 来源，一并保护。 */
function isHzn(sourceKey, host) {
  return host === 'hznzcn.com' || host.endsWith('.hznzcn.com') || sourceKey.startsWith('hzn:');
}

/** 等级短语：数值型性能等级补「级」后缀（如 12.9 → 12.9 级）；其余原样回显。 */
function gradeLabel(grade) {
  if (/级$/.test(grade)) return grade;
  if (/^\d+(\.\d+)?$/.test(grade)) return `${grade} 级`;
  return grade;
}

/** 等级说明：数值型走性能等级框架；S2 走工具钢牌号；未收录回显原值加中性框架。 */
function gradeNote(grade) {
  const numeric = grade.match(/^0*(\d+)\.(\d+)$/);
  if (numeric) {
    const value = `${Number(numeric[1])}.${numeric[2]}`;
    return `${value} 为紧固件性能等级标识：整数部分约对应抗拉强度（×100 MPa），小数点后部分对应屈强比×10。`;
  }
  if (grade === 'S2') {
    return 'S2 为工具钢牌号标识，常用于手动工具。';
  }
  return `${grade}为产品标注的等级标识，具体以实物为准。`;
}

/** 表面处理说明：词典命中走定稿；未收录回显原值加中性框架。 */
function surfaceNote(surface) {
  switch (surface) {
    case '发黑':
      return '发黑（氧化）表面处理，形成氧化膜，主要起防锈与装饰作用。';
    case '镀锌':
      return '镀锌表面处理，用于提高耐锈蚀能力。';
    case '发红':
      return '发红为表面处理/着色工艺，具体效果以实物为准。';
    default:
      return `${surface}为产品标注的表面处理方式，具体效果以实物为准。`;
  }
}

/** 牙别说明：词典命中走定稿；未收录回显原值加中性框架。 */
function threadNote(thread) {
  switch (thread) {
    case '全牙':
      return '全牙：螺纹布满螺杆全长。';
    case '半牙':
      return '半牙：螺杆部分带螺纹，光杆段用于定位或配合。';
    default:
      return `${thread}为产品标注的牙别形式，具体以实物为准。`;
  }
}

/**
 * 拼装概述段（规格 4.2）：
 * `{title}` 起头；规格未出现在标题中时附「，规格 {规格}」；依次补入
 * 材质/等级/牙别/表面处理/标准 短语。任何字段缺失即省略该段，不写「未知/null/无」。
 */
function buildOverview({ title, spec, material, grade, thread, surface, standard }) {
  const parts = [title];
  if (spec && !(title && title.includes(spec))) parts.push(`规格 ${spec}`);
  const attrPhrases = [];
  if (material) attrPhrases.push(`材质 ${material}`);
  if (grade) attrPhrases.push(`等级 ${gradeLabel(grade)}`);
  if (thread) attrPhrases.push(`牙别 ${thread}`);
  if (surface) attrPhrases.push(`${surface}处理`);
  if (standard) attrPhrases.push(`标准 ${standard}`);
  return [...parts, ...attrPhrases].filter(Boolean).join('，');
}

/**
 * 拼装标准/等级/牙别/表面处理说明段（规格 4.2 / 4.4）：
 * 只对命中字段出说明；词典未收录的值回显原值并加中性框架；标准值为「无」已在清洗阶段剔除。
 */
function buildStandardNote({ material, grade, thread, surface, standard }) {
  const segments = [];
  if (material) segments.push(`${material}为产品标注的材质，具体以实物为准。`);
  if (grade) segments.push(gradeNote(grade));
  if (thread) segments.push(threadNote(thread));
  if (surface) segments.push(surfaceNote(surface));
  if (standard) {
    segments.push(`${standard}为产品标注的执行标准号，具体标准内容以标准文本为准。`);
  }
  return segments.join('');
}

/** 拼装包装与计价口径说明（规格 4.2）。 */
function buildPackagingNote({ packagingRaw, isInquiry }) {
  const packagingPart = packagingRaw ? `包装换算：${packagingRaw}。` : '';
  const priceClause = isInquiry
    ? '该商品为询价品，价格需联系报价确认，页面所列面价仅供参考。'
    : '标价按源站千支面价折算，实际成交价格、起订量与交期以对接确认为准。';
  return `${packagingPart}${priceClause}${DISCLAIMER}`;
}

/**
 * 富化主入口。
 * @param {object} product 行记录：title/specs/attributes/brand/category/categoryName/
 *   categoryPath/sourceUrl/priceCapturedAt/priceSource/priceFen/packagingDesc/
 *   unitOptions/unitConversions/importBatch/sourceKey
 * @param {string} nowIso 本次富化时刻 ISO（enrichedAt）
 * @returns {{ enrichment: null, reason: string } | { enrichment: object, reason?: undefined }}
 */
export function buildEnrichment(product, nowIso) {
  const record = product ?? {};
  const specs = record.specs && typeof record.specs === 'object' && !Array.isArray(record.specs)
    ? record.specs
    : {};

  // 4.1 跳过规则（顺序：demo → hzn → manual → unknown-category）
  const sourceKey = cleanValue(record.sourceKey);
  if (!sourceKey) {
    return { enrichment: null, reason: SKIP_REASONS.DEMO };
  }

  const sourceUrl = typeof record.sourceUrl === 'string' && record.sourceUrl.trim()
    ? record.sourceUrl.trim()
    : null;
  const host = hostOf(sourceUrl);
  if (isHzn(sourceKey, host)) {
    return { enrichment: null, reason: SKIP_REASONS.HZN };
  }

  if (record.importBatch === 'manual') {
    return { enrichment: null, reason: SKIP_REASONS.MANUAL };
  }

  const category = cleanValue(record.category);
  const useCase = USE_CASES[category];
  if (!useCase) {
    return { enrichment: null, reason: SKIP_REASONS.UNKNOWN_CATEGORY };
  }

  const title = cleanValue(record.title);
  const spec = cleanValue(specs['规格']);
  const material = cleanValue(specs['材质']);
  const grade = cleanValue(specs['等级']);
  const thread = cleanValue(specs['牙别']);
  const surface = cleanValue(specs['表面处理']);
  const standard = cleanValue(specs['标准']);
  const packagingRaw = cleanValue(specs['包装']) || cleanValue(record.packagingDesc);

  const priceFen = Number(record.priceFen ?? 0);
  const isInquiry = record.priceSource === 'inquiry' || !Number.isFinite(priceFen) || priceFen <= 0;

  const overview = buildOverview({ title, spec, material, grade, thread, surface, standard });
  const standardNote = buildStandardNote({ material, grade, thread, surface, standard });
  const packagingNote = buildPackagingNote({ packagingRaw, isInquiry });

  const capturedAt = record.priceCapturedAt == null ? null : String(record.priceCapturedAt);
  const enrichedAt = typeof nowIso === 'string' && nowIso ? nowIso : new Date().toISOString();

  const enrichment = {
    templateVersion: TEMPLATE_VERSION,
    overview,
    useCase,
    standardNote,
    packagingNote,
    provenance: {
      site: host,
      sourceUrl,
      capturedAt: capturedAt || null,
      disclaimer: DISCLAIMER,
    },
    enrichedAt,
  };

  return { enrichment, reason: undefined };
}

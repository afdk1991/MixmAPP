import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIdStrategy, type IdStrategy } from '@mixmapp/ids';
import { OAUTH_PROVIDER_KEYS, type OAuthProviderKey } from '@mixmapp/contracts';

const here = dirname(fileURLToPath(import.meta.url));

/** 从仓库根读取 .env（存在才读），已存在的进程环境变量优先。 */
export function loadDotEnv(): void {
  const candidates = [
    resolve(here, '../../../.env'),
    resolve(here, '../../.env'),
    resolve(process.cwd(), '.env'),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

const str = (key: string, fallback = ''): string => (process.env[key] ?? fallback).trim();
const num = (key: string, fallback: number): number => {
  const raw = str(key);
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};
/**
 * 壳与本地调试源恒定并入 CORS 白名单：
 * - Android/iOS WebView 壳从 https://localhost、capacitor://localhost 加载本地 H5；
 * - 本地 H5 调试 dev server 走 http://localhost / 127.0.0.1（含 5173 端口）。
 * 这些源不依赖环境变量配置，避免线上漏配导致壳内全站离线。
 */
const BUILTIN_CORS_ORIGINS = [
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
  'http://127.0.0.1',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  // 自有域名族：H5 壳与 API 同站族，避免线上漏配 CORS_ORIGINS 导致预检被拒、商城离线。
  'https://cloud.mixm.top',
  'https://www.mixm.top',
  'https://mixm.top',
  'https://api.mixm.top',
];

const bool = (key: string, fallback = false): boolean => {
  const raw = str(key).toLowerCase();
  if (!raw) return fallback;
  return raw === '1' || raw === 'true' || raw === 'yes';
};

export type DbTarget = 'cloudbase' | 'server';

/** 单个第三方登录渠道的运行时配置：启用状态、凭证、回调与 scope 全部由配置决定。 */
export type OAuthProviderConfig = {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  /** 留空时按 PUBLIC_BASE_URL 自动拼 /api/v1/auth/oauth/<provider>/callback */
  redirectUri: string;
  scope: string;
  /** 渠道特有参数：企业微信 agentId、支付宝公钥等 */
  extra: Record<string, string>;
};

export type Config = {
  env: 'development' | 'test' | 'production';
  appName: string;
  version: string;
  host: string;
  port: number;
  publicBaseUrl: string;
  /**
   * 数据库落点：cloudbase = 权威库（CloudBase 云 PG），server = 云服务器自建 PG。
   * 旧值 local 会被当成 server 处理，避免线上 env 立刻失效。
   */
  dbTarget: DbTarget;
  databaseUrl: string;
  /** 实际取到连接串的环境变量名，便于确认「现在到底连的哪一个」。 */
  databaseUrlSource: string;
  /** 两套库的连接串（可同时存在），后台切换时从这里取。 */
  dbUrls: { cloudbase: string; server: string };
  /**
   * CloudBase PG 的 HTTP 网关（线上默认落点）：没有 TCP 连接串时用
   * `CLOUDBASE_PG_GATEWAY` + `CLOUDBASE_PG_API_KEY` 调 public.mix_exec SQL 桥。
   */
  pgGateway: { url: string; apiKey: string; schema: string };
  /** 管理接口令牌；未设置时 /admin/* 一律 404，不暴露管理面。 */
  adminToken: string;
  /**
   * 后台运营台会话有效期（秒）。
   * ADMIN_TOKEN 只用于换取短期 HttpOnly 会话，不落前端；默认 2 小时，
   * 可按 ADMIN_SESSION_TTL_SEC 覆盖。会话存在 API 进程内存，重启即失效。
   */
  adminSessionTtlSec: number;
  /** 仅当显式设置 ALLOW_MEMORY_STORE=1 时才允许无 DATABASE_URL 启动，默认拒绝。 */
  allowMemoryStore: boolean;
  jwt: { secret: string; accessTtlSec: number; refreshTtlDays: number };
  ids: { strategy: IdStrategy; workerId: number };
  corsOrigins: string[];
  sms: {
    provider: 'console' | 'aliyun';
    echoCode: boolean;
    aliyun: { accessKeyId: string; accessKeySecret: string; signName: string; templateCode: string };
  };
  oauth: {
    /** 配置驱动的渠道表；enabled=false 的渠道不会出现在登录页。 */
    providers: Record<OAuthProviderKey, OAuthProviderConfig>;
    /** 登录完成后允许跳回的来源白名单；'*' 只用于开发/测试。 */
    redirectWhitelist: string[];
    /** state 一次性票据有效期（秒） */
    stateTtlSec: number;
    /** 未提供合法 redirect 时的兜底页面 */
    defaultRedirect: string;
    wechat: { appId: string; appSecret: string };
    qq: { appId: string; appKey: string };
    github: { clientId: string; clientSecret: string };
    apple: { clientId: string };
  };
  /** 一键登录（本机号码认证）网关 */
  onekey: {
    provider: 'dev' | 'http';
    endpoint: string;
    appId: string;
    appSecret: string;
  };
  pay: {
    wechat: {
      appId: string;
      mchId: string;
      serialNo: string;
      privateKey: string;
      apiV3Key: string;
      platformPublicKey: string;
      notifyUrl: string;
    };
    alipay: { appId: string; privateKey: string; alipayPublicKey: string; notifyUrl: string };
  };
  map: { provider: 'dev' | 'amap'; amapKey: string };
  storage: {
    provider: 'dev' | 's3' | 'local';
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBaseUrl: string;
    /** 本地磁盘存储根目录（provider=local 时生效） */
    localDir: string;
    /** 前端可访问的 API 前缀，用于拼上传地址 */
    apiBase: string;
    /** 本地上传地址的签名密钥，默认复用 JWT_SECRET */
    signSecret: string;
  };
  push: {
    provider: 'dev' | 'jpush' | 'fcm';
    jpush: { appKey: string; masterSecret: string };
    fcm: { serviceAccountJson: string; projectId: string };
  };
  ai: {
    provider: 'dev' | 'openai' | 'doubao';
    baseUrl: string;
    apiKey: string;
    model: string;
  };
  rateLimit: { perMinute: number };
  /**
   * 内嵌只读商品目录源（随 API 一起发布的 catalog.json 快照）。
   * auto：DB 里没有真实目录商品时由该源接管商城公开读；off：禁用；force：强制启用。
   * 测试环境默认 off，保证 DB 路径既有测试可预测、且不加载 35MB 文件。
   */
  mall: {
    catalogSource: {
      mode: 'auto' | 'off' | 'force';
      /** MALL_CATALOG_FILE：覆盖默认 catalog.json 路径（相对 cwd 或绝对路径） */
      file: string;
    };
    /**
     * MALL_DEMO_MODE：演示沙箱总闸。
     * - on / 未设置（默认）：下单只做流程校验与明细/金额预览，不写真实订单、不扣库存、不调支付；
     *   响应带 `demo: true`，订单号以 DEMO- 开头。
     * - off：走真实下单链路（写库、扣库存、幂等占位）。
     * 测试环境默认 off，保证既有测试对空库与库存扣减的断言可预测。
     */
    demoMode: boolean;
    /**
     * MALL_SOURCE_STOCK_GATE：库存拦截总闸（唯一真源，只由本文件的这一处读取）
     * - `false` / `off`：一律不按源站库存拦截（旧放行行为）
     * - `true` / 未设置（默认）：分级判定 —— 明确停售/下架/无货才拦，
     *   仅匿名视图推断的「缺货」放行并打「货源待确认」标记
     * - `strict`：恢复旧的全拦截（缺货/无货/下架/停售一律拦）
     *
     * 归属口径：这是「策略」，只放环境变量；`products.stock` / `source_inv_status` /
     * `source_on_sale` 等是「数据」，只描述单个商品，不承担开关心智。
     * 不要在数据库里再加同类策略列，也不要在业务代码里二次解析该环境变量。
     */
    sourceStockMode: 'off' | 'tier' | 'strict';
  };
  /** 待支付订单超时分钟数：超过就取消并归还库存（0 表示关闭自动取消） */
  orderTtlMinutes: number;
  /** 个人数据留存清理（规格 §2）：扫描周期与各实体保留天数；sweepMinutes=0 关闭任务 */
  retention: {
    sweepMinutes: number;
    refreshTokenDays: number;
    oauthStateDays: number;
    smsCodeDays: number;
    deviceSnapshotDays: number;
    cartDays: number;
    orderPiiDays: number;
    deletionChallengeDays: number;
  };
  /** 用户名合规词库：运营方按监管要求补充，逗号/空白分隔 */
  usernameDenylist: string[];
};

function pem(value: string): string {
  return value.replace(/\\n/g, '\n');
}

/** 读取单个 OAuth 渠道：有 id+secret 且未被显式关闭时才启用。 */
function makeOAuthProvider(
  key: OAuthProviderKey,
  clientId: string,
  clientSecret: string,
  defaultScope: string,
  extra: Record<string, string> = {},
  /** 凭证环境变量前缀；默认 OAUTH_<KEY>，个别渠道（微信移动应用）需要独立命名避免与网站应用撞车 */
  envPrefix?: string,
): OAuthProviderConfig {
  const prefix = envPrefix ?? `OAUTH_${key.toUpperCase()}`;
  const overrideRaw = str(`${prefix}_ENABLED`);
  const override =
    overrideRaw === '' ? undefined : overrideRaw === '1' || overrideRaw === 'true' || overrideRaw === 'yes';
  return {
    enabled: Boolean(clientId && clientSecret) && override !== false,
    clientId,
    clientSecret,
    redirectUri: str(`${prefix}_REDIRECT_URI`),
    scope: str(`${prefix}_SCOPE`, defaultScope),
    extra,
  };
}

/** 按环境变量组装渠道表；未配置凭证的渠道保持 enabled=false，登录页不渲染。 */
function buildOAuthProviders(env: Config['env']): Record<OAuthProviderKey, OAuthProviderConfig> {
  const providers = {} as Record<OAuthProviderKey, OAuthProviderConfig>;
  const wechat = makeOAuthProvider(
    'wechat',
    str('OAUTH_WECHAT_APP_ID'),
    str('OAUTH_WECHAT_APP_SECRET'),
    'snsapi_login',
    { mode: 'qr' },
  );
  // 公众号与开放平台扫码登录是两套应用，凭证必须分开，避免一方开通把另一方误判为可用。
  const wechatMp = makeOAuthProvider(
    'wechat_mp',
    str('OAUTH_WECHAT_MP_APP_ID'),
    str('OAUTH_WECHAT_MP_APP_SECRET'),
    'snsapi_userinfo',
    { mode: 'mp' },
  );
  const alipay = makeOAuthProvider(
    'alipay',
    str('OAUTH_ALIPAY_APP_ID'),
    pem(str('OAUTH_ALIPAY_PRIVATE_KEY')),
    'auth_user',
    { alipayPublicKey: pem(str('OAUTH_ALIPAY_PUBLIC_KEY')) },
  );
  // 支付宝必须能验签回包，缺公钥时视为未配置，避免不安全地信任响应。
  alipay.enabled = alipay.enabled && Boolean(alipay.extra.alipayPublicKey);

  providers.wechat = wechat;
  providers.wechat_mp = wechatMp;
  // 小程序与公众号/网站应用是三套独立应用，凭证必须分开；union_id 归属开放平台账号，可共用合并逻辑。
  providers.wechat_mini = makeOAuthProvider(
    'wechat_mini',
    str('OAUTH_WECHAT_MINI_APP_ID'),
    str('OAUTH_WECHAT_MINI_APP_SECRET'),
    '',
  );
  // 微信移动应用 SDK 走开放平台的移动应用 AppID，与网站应用扫码登录不是同一个应用。
  providers.wechat_app = makeOAuthProvider(
    'wechat_app',
    str('OAUTH_WECHAT_MOBILE_APP_ID'),
    str('OAUTH_WECHAT_MOBILE_APP_SECRET'),
    '',
    {},
    'OAUTH_WECHAT_MOBILE_APP',
  );
  providers.huawei = makeOAuthProvider(
    'huawei',
    str('OAUTH_HUAWEI_CLIENT_ID'),
    str('OAUTH_HUAWEI_CLIENT_SECRET'),
    'openid profile',
  );
  providers.feishu = makeOAuthProvider(
    'feishu',
    str('OAUTH_FEISHU_APP_ID'),
    str('OAUTH_FEISHU_APP_SECRET'),
    '',
  );
  providers.qq = makeOAuthProvider('qq', str('OAUTH_QQ_APP_ID'), str('OAUTH_QQ_APP_KEY'), 'get_user_info');
  providers.weibo = makeOAuthProvider(
    'weibo',
    str('OAUTH_WEIBO_APP_ID'),
    str('OAUTH_WEIBO_APP_SECRET'),
    '',
  );
  providers.alipay = alipay;
  providers.douyin = makeOAuthProvider(
    'douyin',
    str('OAUTH_DOUYIN_CLIENT_KEY'),
    str('OAUTH_DOUYIN_CLIENT_SECRET'),
    'user_info',
  );
  providers.dingtalk = makeOAuthProvider(
    'dingtalk',
    str('OAUTH_DINGTALK_CLIENT_ID'),
    str('OAUTH_DINGTALK_CLIENT_SECRET'),
    'openid',
  );
  providers.wecom = makeOAuthProvider(
    'wecom',
    str('OAUTH_WECOM_CORP_ID'),
    str('OAUTH_WECOM_APP_SECRET'),
    '',
    { agentId: str('OAUTH_WECOM_AGENT_ID') },
  );
  const appleTeamId = str('OAUTH_APPLE_TEAM_ID');
  const appleKeyId = str('OAUTH_APPLE_KEY_ID');
  const applePrivateKey = pem(str('OAUTH_APPLE_PRIVATE_KEY'));
  // 未直接提供 client_secret 时，用 TeamID/KeyID/私钥在运行时生成 ES256 客户端密钥。
  const appleSecret =
    str('OAUTH_APPLE_CLIENT_SECRET') ||
    (appleTeamId && appleKeyId && applePrivateKey ? 'generated-by-es256' : '');
  providers.apple = makeOAuthProvider(
    'apple',
    str('OAUTH_APPLE_CLIENT_ID'),
    appleSecret,
    'name email',
    { teamId: appleTeamId, keyId: appleKeyId, privateKey: applePrivateKey },
  );
  providers.google = makeOAuthProvider(
    'google',
    str('OAUTH_GOOGLE_CLIENT_ID'),
    str('OAUTH_GOOGLE_CLIENT_SECRET'),
    'openid email profile',
  );
  providers.facebook = makeOAuthProvider(
    'facebook',
    str('OAUTH_FACEBOOK_CLIENT_ID'),
    str('OAUTH_FACEBOOK_CLIENT_SECRET'),
    'public_profile',
  );
  providers.github = makeOAuthProvider(
    'github',
    str('OAUTH_GITHUB_CLIENT_ID'),
    str('OAUTH_GITHUB_CLIENT_SECRET'),
    'read:user',
  );
  providers.gitee = makeOAuthProvider(
    'gitee',
    str('OAUTH_GITEE_CLIENT_ID'),
    str('OAUTH_GITEE_CLIENT_SECRET'),
    'user_info',
  );
  // 本地 mock 只在非生产环境显式开启，用于无凭证联调与自动化测试。
  providers.mock = {
    enabled: env !== 'production' && bool('OAUTH_MOCK_ENABLED'),
    clientId: 'mock',
    clientSecret: 'mock',
    redirectUri: '',
    scope: '',
    extra: {},
  };
  return providers;
}

export function loadConfig(): Config {
  const env = (str('NODE_ENV', 'development') as Config['env']) ?? 'development';
  const jwtSecret = str('JWT_SECRET', env === 'production' ? '' : 'mixmapp-dev-secret-change-me-0123456789');
  if (!jwtSecret) {
    throw new Error('生产环境必须设置 JWT_SECRET（至少 32 字节随机串）');
  }
  // 数据库落点：默认 server（云服务器自建 PG，项目唯一权威库）。
  // DB_TARGET=cloudbase 时切到 CloudBase 云 PG（仅作为可选备援保留）。
  // 兼容旧值 local（等价于 server），避免线上 env 立刻失效。
  const rawTarget = str('DB_TARGET', 'server');
  const dbTarget: DbTarget = rawTarget === 'server' || rawTarget === 'local' ? 'server' : 'cloudbase';
  const cloudUrl = str('DATABASE_URL_CLOUDBASE');
  const serverUrl = str('DATABASE_URL_LOCAL') || str('DATABASE_URL_SERVER');
  const genericUrl = str('DATABASE_URL');
  const primary = dbTarget === 'cloudbase' ? cloudUrl : serverUrl;
  const databaseUrl = primary || genericUrl;
  const databaseUrlSource = primary
    ? dbTarget === 'cloudbase'
      ? 'DATABASE_URL_CLOUDBASE'
      : str('DATABASE_URL_LOCAL')
        ? 'DATABASE_URL_LOCAL'
        : 'DATABASE_URL_SERVER'
    : 'DATABASE_URL';
  const publicBaseUrl = str('PUBLIC_BASE_URL', 'http://localhost:8080');
  const oauthProviders = buildOAuthProviders(env);
  const whitelistRaw = str('OAUTH_REDIRECT_WHITELIST')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  // 生产环境默认只允许 API 自身来源，H5/站点来源必须显式加入白名单。
  const publicOrigin = (() => {
    try {
      return new URL(publicBaseUrl).origin;
    } catch {
      return '';
    }
  })();
  const oauthRedirectWhitelist =
    whitelistRaw.length > 0 ? whitelistRaw : env === 'production' ? [publicOrigin].filter(Boolean) : ['*'];
  return {
    env,
    appName: str('APP_NAME', 'MixmAPP'),
    version: str('APP_VERSION', '0.0.2'),
    host: str('HOST', '0.0.0.0'),
    port: num('PORT', 8080),
    publicBaseUrl,
    dbTarget,
    databaseUrl,
    databaseUrlSource,
    dbUrls: { cloudbase: cloudUrl, server: serverUrl },
    pgGateway: {
      url: str('CLOUDBASE_PG_GATEWAY'),
      apiKey: str('CLOUDBASE_PG_API_KEY'),
      schema: str('CLOUDBASE_PG_SCHEMA') || 'mixmapp',
    },
    adminToken: str('ADMIN_TOKEN'),
    adminSessionTtlSec: num('ADMIN_SESSION_TTL_SEC', 7200),
    allowMemoryStore: bool('ALLOW_MEMORY_STORE'),
    jwt: {
      secret: jwtSecret,
      accessTtlSec: num('JWT_ACCESS_TTL_SEC', 900),
      refreshTtlDays: num('JWT_REFRESH_TTL_DAYS', 30),
    },
    ids: {
      strategy: parseIdStrategy(str('ID_STRATEGY'), 'snowflake'),
      workerId: num('SNOWFLAKE_WORKER_ID', 0),
    },
    corsOrigins: (() => {
      const configured = str('CORS_ORIGINS', '*')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      // 生产环境禁止「* + credentials」组合：@fastify/cors 会把任意来源原样回显，
      // 等于对全部站点开放带凭据的跨域读取。未显式配置时只保留内置自有域名族，
      // 仍覆盖壳 / H5 / API 自身来源，不会因收紧导致线上离线。
      if (env === 'production' && configured.includes('*')) {
        return [...new Set([publicOrigin, ...BUILTIN_CORS_ORIGINS].filter(Boolean))];
      }
      return [
        ...new Set([
          ...configured,
          // 壳自身来源（PUBLIC_BASE_URL 的 origin）自动入白名单：
          // 即使 env 漏配，H5 壳同源族也能通过预检，不会整站离线。
          publicOrigin,
          ...BUILTIN_CORS_ORIGINS,
        ].filter(Boolean)),
      ];
    })(),
    sms: {
      provider: str('SMS_PROVIDER', 'console') === 'aliyun' ? 'aliyun' : 'console',
      echoCode: bool('DEV_ECHO_SMS_CODE', env !== 'production'),
      aliyun: {
        accessKeyId: str('ALIYUN_SMS_ACCESS_KEY_ID'),
        accessKeySecret: str('ALIYUN_SMS_ACCESS_KEY_SECRET'),
        signName: str('ALIYUN_SMS_SIGN_NAME', 'MixmAPP'),
        templateCode: str('ALIYUN_SMS_TEMPLATE_CODE'),
      },
    },
    oauth: {
      providers: oauthProviders,
      redirectWhitelist: oauthRedirectWhitelist,
      stateTtlSec: num('OAUTH_STATE_TTL_SEC', 600),
      defaultRedirect:
        str('OAUTH_DEFAULT_REDIRECT') || `${publicBaseUrl.replace(/\/+$/, '')}/pages/auth/login`,
      wechat: { appId: str('OAUTH_WECHAT_APP_ID'), appSecret: str('OAUTH_WECHAT_APP_SECRET') },
      qq: { appId: str('OAUTH_QQ_APP_ID'), appKey: str('OAUTH_QQ_APP_KEY') },
      github: {
        clientId: str('OAUTH_GITHUB_CLIENT_ID'),
        clientSecret: str('OAUTH_GITHUB_CLIENT_SECRET'),
      },
      apple: { clientId: str('OAUTH_APPLE_CLIENT_ID') },
    },
    onekey: {
      provider: str('ONEKEY_PROVIDER', 'dev') === 'http' ? 'http' : 'dev',
      endpoint: str('ONEKEY_ENDPOINT'),
      appId: str('ONEKEY_APP_ID'),
      appSecret: str('ONEKEY_APP_SECRET'),
    },
    pay: {
      wechat: {
        appId: str('PAY_WECHAT_APP_ID'),
        mchId: str('PAY_WECHAT_MCH_ID'),
        serialNo: str('PAY_WECHAT_SERIAL_NO'),
        privateKey: pem(str('PAY_WECHAT_PRIVATE_KEY')),
        apiV3Key: str('PAY_WECHAT_API_V3_KEY'),
        platformPublicKey: pem(str('PAY_WECHAT_PLATFORM_PUBLIC_KEY')),
        notifyUrl: str('PAY_WECHAT_NOTIFY_URL'),
      },
      alipay: {
        appId: str('PAY_ALIPAY_APP_ID'),
        privateKey: pem(str('PAY_ALIPAY_PRIVATE_KEY')),
        alipayPublicKey: pem(str('PAY_ALIPAY_PUBLIC_KEY')),
        notifyUrl: str('PAY_ALIPAY_NOTIFY_URL'),
      },
    },
    map: {
      provider: str('MAP_PROVIDER', 'dev') === 'amap' ? 'amap' : 'dev',
      amapKey: str('AMAP_KEY'),
    },
    storage: {
      provider: (() => {
        const raw = str('STORAGE_PROVIDER', 'local');
        return raw === 's3' || raw === 'dev' ? raw : 'local';
      })() as Config['storage']['provider'],
      endpoint: str('S3_ENDPOINT', 'https://s3.amazonaws.com'),
      region: str('S3_REGION', 'auto'),
      bucket: str('S3_BUCKET'),
      accessKeyId: str('S3_ACCESS_KEY_ID'),
      secretAccessKey: str('S3_SECRET_ACCESS_KEY'),
      publicBaseUrl: str('S3_PUBLIC_BASE_URL'),
      localDir: str('STORAGE_DIR', env === 'production' ? '/var/lib/mixmapp/storage' : './storage'),
      apiBase: str('STORAGE_API_BASE', '/mixmapp/api/v1'),
      signSecret: str('STORAGE_SIGN_SECRET', jwtSecret),
    },
    push: {
      provider: (str('PUSH_PROVIDER', 'dev') as Config['push']['provider']) || 'dev',
      jpush: { appKey: str('JPUSH_APP_KEY'), masterSecret: str('JPUSH_MASTER_SECRET') },
      fcm: {
        serviceAccountJson: str('FCM_SERVICE_ACCOUNT_JSON'),
        projectId: str('FCM_PROJECT_ID'),
      },
    },
    ai: {
      provider: (str('AI_PROVIDER', 'dev') as Config['ai']['provider']) || 'dev',
      baseUrl: str('AI_BASE_URL', 'https://ark.cn-beijing.volces.com/api/v3'),
      apiKey: str('AI_API_KEY'),
      model: str('AI_MODEL', 'doubao-pro-32k'),
    },
    rateLimit: { perMinute: num('RATE_LIMIT_PER_MINUTE', 60) },
    mall: {
      catalogSource: {
        mode: ((): 'auto' | 'off' | 'force' => {
          const raw = str('MALL_CATALOG_SOURCE', env === 'test' ? 'off' : 'auto').toLowerCase();
          if (raw === 'force') return 'force';
          if (raw === 'off') return 'off';
          return 'auto';
        })(),
        file: str('MALL_CATALOG_FILE'),
      },
      /**
       * 一个环境变量三档回退：MALL_SOURCE_STOCK_GATE=false 全放行，
       * =strict 回到旧的全拦截，true/未设置走分级判定。
       */
      sourceStockMode: ((): 'off' | 'tier' | 'strict' => {
        const raw = str('MALL_SOURCE_STOCK_GATE', 'tier').trim().toLowerCase();
        if (raw === 'strict') return 'strict';
        if (raw === 'false' || raw === '0' || raw === 'off' || raw === 'no') return 'off';
        return 'tier';
      })(),
      /**
       * 演示沙箱：测试环境默认 off（库存/订单断言需要真实链路）；
       * 其余环境默认 on，避免演示站误产生真实订单与扣库存。
       */
      demoMode: ((): boolean => {
        const raw = str('MALL_DEMO_MODE', env === 'test' ? 'off' : 'on').trim().toLowerCase();
        return !['false', '0', 'off', 'no'].includes(raw);
      })(),
    },
    orderTtlMinutes: num('ORDER_TTL_MINUTES', 30),
    retention: {
      sweepMinutes: num('RETENTION_SWEEP_MINUTES', 360),
      refreshTokenDays: num('RETENTION_REFRESH_TOKEN_DAYS', 7),
      oauthStateDays: num('RETENTION_OAUTH_STATE_DAYS', 1),
      smsCodeDays: num('RETENTION_SMS_CODE_DAYS', 7),
      deviceSnapshotDays: num('RETENTION_DEVICE_SNAPSHOT_DAYS', 180),
      cartDays: num('RETENTION_CART_DAYS', 90),
      orderPiiDays: num('RETENTION_ORDER_PII_DAYS', 180),
      deletionChallengeDays: num('RETENTION_DELETION_CHALLENGE_DAYS', 1),
    },
    usernameDenylist: str('USERNAME_DENYLIST')
      .split(/[,，、\s]+/)
      .map((item) => item.trim())
      .filter(Boolean),
  };
}

/** 健康检查展示用：只给出连接串里的 host:port，绝不带账号密码。 */
export function dbHostOf(url: string): string {
  if (!url) return 'none';
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}${parsed.port ? ':' + parsed.port : ''}`;
  } catch {
    return 'unparsable';
  }
}

/** 给健康检查用的能力快照，绝不外泄密钥。 */
export function capabilitySnapshot(config: Config): Record<string, string> {
  const aiUnconfigured = config.ai.provider === 'dev' || !config.ai.apiKey;
  const ai = config.env === 'production' && aiUnconfigured ? 'disabled' : config.ai.provider;
  return {
    sms: config.sms.provider,
    wechatOauth: config.oauth.providers.wechat.enabled ? 'on' : 'off',
    qqOauth: config.oauth.providers.qq.enabled ? 'on' : 'off',
    githubOauth: config.oauth.providers.github.enabled ? 'on' : 'off',
    appleOauth: config.oauth.providers.apple.enabled ? 'on' : 'off',
    oauthProviders: OAUTH_PROVIDER_KEYS.map(
      (key) => `${key}:${config.oauth.providers[key].enabled ? 'on' : 'off'}`,
    ).join(','),
    onekey: config.onekey.provider,
    wechatPay: config.pay.wechat.mchId ? 'on' : 'off',
    alipay: config.pay.alipay.appId ? 'on' : 'off',
    map: config.map.provider,
    storage: config.storage.provider,
    push: config.push.provider,
    ai,
  };
}

export function projectRoot(): string {
  return resolve(here, '../../..');
}

/** 迁移 SQL 目录：兼容仓库内运行、dist 运行与线上 release 布局。 */
export function sqlDir(): string {
  const candidates = [
    process.env.SQL_DIR?.trim(),
    join(projectRoot(), 'infra', 'sql'),
    resolve(here, '..', 'infra', 'sql'),
    resolve(process.cwd(), 'infra', 'sql'),
  ].filter((item): item is string => Boolean(item));
  const found = candidates.find((dir) => existsSync(dir));
  return found ?? candidates[1] ?? join(projectRoot(), 'infra', 'sql');
}

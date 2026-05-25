export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 加价模板
CREATE TABLE IF NOT EXISTS pricing_templates (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  type          TEXT NOT NULL DEFAULT 'custom',
  description   TEXT,
  hot_threshold INTEGER NOT NULL DEFAULT 5000,
  tiers         TEXT NOT NULL,          -- JSON
  shipping_add  REAL NOT NULL DEFAULT 0,
  is_default    INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

-- 商品
CREATE TABLE IF NOT EXISTS products (
  id              TEXT PRIMARY KEY,
  platform        TEXT NOT NULL DEFAULT 'jd',
  sku_id          TEXT NOT NULL,
  spu_id          TEXT,
  title           TEXT NOT NULL,
  price           REAL NOT NULL,
  monthly_sales   INTEGER NOT NULL DEFAULT 0,
  product_type    TEXT NOT NULL DEFAULT 'normal',
  main_image      TEXT,
  carousel_images TEXT,                 -- JSON
  category        TEXT,
  category_id     TEXT,
  shop_name       TEXT,
  detail_url      TEXT,
  template_id     TEXT REFERENCES pricing_templates(id),
  max_source_cost REAL,
  my_target_price REAL,
  status          TEXT NOT NULL DEFAULT 'pending',
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_status      ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_type        ON products(product_type);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);

-- 供应商
CREATE TABLE IF NOT EXISTS suppliers (
  id                 TEXT PRIMARY KEY,
  product_id         TEXT NOT NULL REFERENCES products(id),
  shop_name          TEXT,
  shop_url           TEXT,
  item_url           TEXT,
  price              REAL NOT NULL,
  moq                TEXT,
  image_match_score  REAL,
  can_jd_express     INTEGER NOT NULL DEFAULT 0,
  contact_status     TEXT NOT NULL DEFAULT 'pending',
  is_qualified       INTEGER NOT NULL DEFAULT 0,
  our_target_price   REAL,
  max_cost           REAL,
  supplier_image     TEXT,
  notes              TEXT,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_suppliers_product_id     ON suppliers(product_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_contact_status ON suppliers(contact_status);
CREATE INDEX IF NOT EXISTS idx_suppliers_is_qualified   ON suppliers(is_qualified);

-- 店铺
CREATE TABLE IF NOT EXISTS stores (
  id            TEXT PRIMARY KEY,
  miaoshou_id   TEXT UNIQUE,
  shop_name     TEXT NOT NULL,
  platform      TEXT NOT NULL DEFAULT 'jd',
  category_tags TEXT,                   -- JSON
  daily_quota   INTEGER NOT NULL DEFAULT 20,
  listed_count  INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    INTEGER NOT NULL
);

-- 每日铺货配额
CREATE TABLE IF NOT EXISTS daily_quota_log (
  store_id  TEXT NOT NULL REFERENCES stores(id),
  date      TEXT NOT NULL,
  count     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, date)
);

-- 铺货分配
CREATE TABLE IF NOT EXISTS assignments (
  id               TEXT PRIMARY KEY,
  product_id       TEXT NOT NULL REFERENCES products(id),
  store_id         TEXT NOT NULL REFERENCES stores(id),
  supplier_id      TEXT REFERENCES suppliers(id),
  status           TEXT NOT NULL DEFAULT 'pending',
  miaoshou_item_id TEXT,
  our_price        REAL,
  error_msg        TEXT,
  listed_at        INTEGER,
  created_at       INTEGER NOT NULL,
  UNIQUE(product_id, store_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_status ON assignments(status);

-- 消息模板
CREATE TABLE IF NOT EXISTS message_templates (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  content    TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- 沟通记录
CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  supplier_id   TEXT NOT NULL REFERENCES suppliers(id),
  direction     TEXT NOT NULL,
  content       TEXT NOT NULL,
  template_id   TEXT,
  sent_at       INTEGER NOT NULL,
  reply_content TEXT,
  replied_at    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_messages_supplier_id ON messages(supplier_id);

-- 任务队列
CREATE TABLE IF NOT EXISTS tasks (
  id           TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  progress     INTEGER NOT NULL DEFAULT 0,
  total        INTEGER NOT NULL DEFAULT 0,
  current      INTEGER NOT NULL DEFAULT 0,
  payload      TEXT,                    -- JSON
  result       TEXT,                    -- JSON
  error_msg    TEXT,
  created_at   INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

-- 账号配置
CREATE TABLE IF NOT EXISTS account_configs (
  id              TEXT PRIMARY KEY,
  platform        TEXT NOT NULL UNIQUE,
  name            TEXT,
  is_logged_in    INTEGER NOT NULL DEFAULT 0,
  last_login_at   INTEGER,
  cookie_expire_at INTEGER
);

-- 应用配置（KV）
CREATE TABLE IF NOT EXISTS app_config (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

export const DEFAULT_DATA_SQL = `
-- 默认爆品模板
INSERT OR IGNORE INTO pricing_templates
  (id, name, type, description, hot_threshold, tiers, shipping_add, is_default, created_at, updated_at)
VALUES (
  'default-hot',
  '爆品模板（默认）',
  'hot',
  '月销 ≥ 5000 的爆品，低倍率保持价格竞争力',
  5000,
  '[
    {"minSourcePrice":0,  "maxSourcePrice":20,        "multiplier":150,"fixedAdd":3,"decimalMode":"floor"},
    {"minSourcePrice":20, "maxSourcePrice":50,        "multiplier":145,"fixedAdd":3,"decimalMode":"floor"},
    {"minSourcePrice":50, "maxSourcePrice":80,        "multiplier":140,"fixedAdd":3,"decimalMode":"floor"},
    {"minSourcePrice":80, "maxSourcePrice":110,       "multiplier":135,"fixedAdd":3,"decimalMode":"floor"},
    {"minSourcePrice":110,"maxSourcePrice":999999999, "multiplier":130,"fixedAdd":3,"decimalMode":"floor"}
  ]',
  0,
  1,
  strftime('%s','now') * 1000,
  strftime('%s','now') * 1000
);

-- 默认非爆品模板
INSERT OR IGNORE INTO pricing_templates
  (id, name, type, description, hot_threshold, tiers, shipping_add, is_default, created_at, updated_at)
VALUES (
  'default-normal',
  '非爆品模板（默认）',
  'normal',
  '月销 < 5000 的普通品，高倍率获取更多利润',
  5000,
  '[
    {"minSourcePrice":0,   "maxSourcePrice":10,        "multiplier":100,"fixedAdd":3,"decimalMode":"keep2"},
    {"minSourcePrice":10,  "maxSourcePrice":20,        "multiplier":120,"fixedAdd":3,"decimalMode":"keep2"},
    {"minSourcePrice":20,  "maxSourcePrice":100,       "multiplier":135,"fixedAdd":3,"decimalMode":"keep2"},
    {"minSourcePrice":100, "maxSourcePrice":999999999, "multiplier":130,"fixedAdd":3,"decimalMode":"keep2"}
  ]',
  0,
  1,
  strftime('%s','now') * 1000,
  strftime('%s','now') * 1000
);

-- 默认消息模板
INSERT OR IGNORE INTO message_templates (id, name, content, is_default, created_at)
VALUES (
  'default-jd-express',
  '询问京东快递（默认）',
  '您好，我是京东商家，看到贵店有{{productName}}，请问可以支持单发京东快递吗？如果可以麻烦发一下报价单，谢谢！',
  1,
  strftime(''%s'',''now'') * 1000
);

-- 账号配置初始化
INSERT OR IGNORE INTO account_configs (id, platform, is_logged_in) VALUES ('jd',      'jd',       0);
INSERT OR IGNORE INTO account_configs (id, platform, is_logged_in) VALUES ('1688',    '1688',     0);
INSERT OR IGNORE INTO account_configs (id, platform, is_logged_in) VALUES ('miaoshou','miaoshou', 0);
`

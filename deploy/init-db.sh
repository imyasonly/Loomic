#!/usr/bin/env bash
set -euo pipefail

# 将 riffwave_studio_mysql8.sql 导入服务器上已有的 rock-mysql 容器
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  source "${ENV_FILE}"
  set +a
fi

MYSQL_CONTAINER="${MYSQL_CONTAINER:-rock-mysql}"
MYSQL_PASS="${MYSQL_PASSWORD:-${DB_PASS:-}}"

if [[ -z "${MYSQL_PASS}" ]]; then
  echo "ERROR: 请先在 deploy/.env 中配置 MYSQL_PASSWORD"
  exit 1
fi

echo "==> 正在向 ${MYSQL_CONTAINER} 导入 riffwave_studio 表结构..."
docker exec -i "${MYSQL_CONTAINER}" mysql -uroot -p"${MYSQL_PASS}" < "${SCRIPT_DIR}/sql/riffwave_studio_mysql8.sql"
echo "==> 数据库 riffwave_studio 初始化完成！"

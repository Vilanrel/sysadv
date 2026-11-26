#!/bin/sh
set -eu

# The Railway private-network DNS server is injected into the container.
# Resolve it at every Web container start instead of baking in an IP.
dns_server="$(awk '$1 == "nameserver" { print $2; exit }' /etc/resolv.conf)"
if [ -z "$dns_server" ]; then
  echo "sysadv-web: no DNS resolver in /etc/resolv.conf" >&2
  exit 1
fi

case "$dns_server" in
  *:*) dns_server="[$dns_server]" ;;
esac

api_host="${SYSADV_API_HOST:-sysadvapi.railway.internal}"
api_port="${SYSADV_API_PORT:-8080}"
case "$api_host" in
  *[!A-Za-z0-9.-]*) echo "sysadv-web: invalid API host" >&2; exit 1 ;;
esac
case "$api_port" in
  *[!0-9]*|??????*) echo "sysadv-web: invalid API port" >&2; exit 1 ;;
esac
if [ "$api_port" -lt 1 ] || [ "$api_port" -gt 65535 ]; then
  echo "sysadv-web: invalid API port" >&2
  exit 1
fi

sed -e "s|__DNS_RESOLVER__|$dns_server|g" \
  -e "s|__API_HOST__|$api_host|g" \
  -e "s|__API_PORT__|$api_port|g" \
  /etc/nginx/conf.d/default.conf.template \
  > /etc/nginx/conf.d/default.conf

nginx -t

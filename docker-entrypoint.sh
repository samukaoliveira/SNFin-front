#!/bin/sh
set -eu

: "${API_UPSTREAM:=contas-java:8080}"
export API_UPSTREAM
envsubst '${API_UPSTREAM}' < /etc/nginx/default.conf.template > /etc/nginx/conf.d/default.conf
exec nginx -g 'daemon off;'

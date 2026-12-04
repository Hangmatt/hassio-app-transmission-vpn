#!/usr/bin/with-contenv bashio
set -Eeuo pipefail

declare setting
declare scope

for scope in default all; do
    setting="/proc/sys/net/ipv6/conf/${scope}/disable_ipv6"
    if [[ ! -e "${setting}" ]]; then
        bashio::log.error "Cannot enforce IPv4-only networking: ${setting} is unavailable"
        exit 1
    fi
    if ! printf '1\n' > "${setting}"; then
        bashio::log.error "Cannot disable IPv6 in the add-on network namespace via ${setting}"
        exit 1
    fi
done

setting=/proc/sys/net/ipv6/conf/default/disable_ipv6
if [[ "$(<"${setting}")" != "1" ]]; then
    bashio::log.error 'IPv6 remains enabled by default for newly created interfaces'
    exit 1
fi

for setting in /proc/sys/net/ipv6/conf/*/disable_ipv6; do
    scope="${setting#/proc/sys/net/ipv6/conf/}"
    scope="${scope%/disable_ipv6}"
    if [[ "${scope}" == "all" || "${scope}" == "default" ]]; then
        continue
    fi
    if [[ "$(<"${setting}")" != "1" ]]; then
        bashio::log.error "IPv6 remains enabled on interface ${scope}"
        exit 1
    fi
done

bashio::log.info 'IPv6 disabled for all interfaces in the add-on network namespace'

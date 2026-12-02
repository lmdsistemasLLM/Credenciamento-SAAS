const os = require('os');

const LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1'
]);

function normalizeHost(rawHost) {
  if (!rawHost) {
    return null;
  }

  const safeHost = String(rawHost).trim().toLowerCase();

  if (!safeHost) {
    return null;
  }

  if (safeHost.startsWith('[')) {
    const closingIndex = safeHost.indexOf(']');
    return closingIndex >= 0 ? safeHost.slice(1, closingIndex) : safeHost;
  }

  const colonMatches = safeHost.match(/:/g) || [];
  if (colonMatches.length === 1) {
    return safeHost.split(':')[0];
  }

  return safeHost;
}

function isIpv4Host(host) {
  const safeHost = normalizeHost(host);

  if (!safeHost || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(safeHost)) {
    return false;
  }

  return safeHost
    .split('.')
    .every((part) => Number(part) >= 0 && Number(part) <= 255);
}

function isIpv6Host(host) {
  const safeHost = normalizeHost(host);

  if (!safeHost) {
    return false;
  }

  return safeHost.includes(':');
}

function isIpHost(host) {
  return isIpv4Host(host) || isIpv6Host(host);
}

function isPrivateIpv4Host(host) {
  if (!isIpv4Host(host)) {
    return false;
  }

  const [first, second] = normalizeHost(host).split('.').map(Number);

  return first === 10
    || first === 192 && second === 168
    || first === 172 && second >= 16 && second <= 31;
}

function isLocalHost(host) {
  const safeHost = normalizeHost(host);
  return Boolean(safeHost) && LOCAL_HOSTS.has(safeHost);
}

function getNetworkIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const interfaceEntries of Object.values(interfaces)) {
    for (const entry of interfaceEntries || []) {
      if (!entry || entry.internal || entry.family !== 'IPv4') {
        continue;
      }

      addresses.push(entry.address);
    }
  }

  const uniqueAddresses = [...new Set(addresses)];
  const privateAddresses = uniqueAddresses.filter((address) => isPrivateIpv4Host(address));

  return privateAddresses.length ? privateAddresses : uniqueAddresses;
}

function getPreferredNetworkIpv4Address() {
  return getNetworkIpv4Addresses()[0] || null;
}

module.exports = {
  LOCAL_HOSTS,
  normalizeHost,
  isIpv4Host,
  isIpv6Host,
  isIpHost,
  isPrivateIpv4Host,
  isLocalHost,
  getNetworkIpv4Addresses,
  getPreferredNetworkIpv4Address
};

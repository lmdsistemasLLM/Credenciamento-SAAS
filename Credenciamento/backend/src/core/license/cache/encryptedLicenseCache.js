const crypto = require('crypto');
const fs = require('fs/promises');
const {
  LICENSE_CACHE_DIRECTORY,
  LICENSE_CACHE_FILEPATH
} = require('../types/licenseConstants');

const deriveEncryptionKey = (secret) => {
  return crypto.createHash('sha256').update(String(secret || '')).digest();
};

const encryptPayload = (payload, secret) => {
  const iv = crypto.randomBytes(12);
  const key = deriveEncryptionKey(secret);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const serializedPayload = JSON.stringify(payload);
  const encryptedBuffer = Buffer.concat([
    cipher.update(serializedPayload, 'utf8'),
    cipher.final()
  ]);
  const authTag = cipher.getAuthTag();

  return JSON.stringify({
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    payload: encryptedBuffer.toString('base64')
  });
};

const decryptPayload = (encryptedValue, secret) => {
  const parsed = JSON.parse(encryptedValue);
  const key = deriveEncryptionKey(secret);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(parsed.iv, 'base64')
  );

  decipher.setAuthTag(Buffer.from(parsed.authTag, 'base64'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.payload, 'base64')),
    decipher.final()
  ]);

  return JSON.parse(decrypted.toString('utf8'));
};

class EncryptedLicenseCache {
  async load(secret) {
    try {
      const encryptedPayload = await fs.readFile(LICENSE_CACHE_FILEPATH, 'utf8');
      return decryptPayload(encryptedPayload, secret);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  }

  async save(secret, payload) {
    await fs.mkdir(LICENSE_CACHE_DIRECTORY, { recursive: true });
    const encryptedPayload = encryptPayload(payload, secret);
    await fs.writeFile(LICENSE_CACHE_FILEPATH, encryptedPayload, 'utf8');
  }

  async clear() {
    try {
      await fs.unlink(LICENSE_CACHE_FILEPATH);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }
}

module.exports = new EncryptedLicenseCache();


import { createCipheriv, createDecipheriv, randomBytes, pbkdf2 } from 'crypto';
import { promisify } from 'util';
import { Buffer } from 'buffer';

const pbkdf2Async = promisify(pbkdf2);

// ==========================================
// CONFIGURAÇÃO DE SEGURANÇA
// ==========================================

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

if (!ENCRYPTION_KEY) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('🚨 ERRO CRÍTICO: ENCRYPTION_KEY é obrigatória em produção!');
  } else {
    console.warn('⚠️ AVISO DE SEGURANÇA: ENCRYPTION_KEY não definida. Usando chave de desenvolvimento insegura.');
  }
}

const MASTER_SECRET = ENCRYPTION_KEY || 'dev-temp-key-change-in-production-immediately';

const SECURITY_CONFIG = {
  // AES-256-GCM para encriptação autenticada (Integridade + Confidencialidade)
  algorithm: 'aes-256-gcm' as const,
  keyLength: 32, // 256 bits
  ivLength: 16,  // 128 bits
  saltLength: 32,
  tagLength: 16,
  // Iterações ajustadas para 100k para balancear segurança e performance em operações de lote
  pbkdf2Iterations: 100000, 
  digest: 'sha512'
};

// ==========================================
// FUNÇÕES CORE (DERIVAÇÃO DE CHAVES)
// ==========================================

/**
 * Deriva uma chave segura usando PBKDF2 (Padrão atual)
 */
async function deriveKeyPBKDF2(salt: Buffer): Promise<Buffer> {
  return await pbkdf2Async(
    MASTER_SECRET, 
    salt, 
    SECURITY_CONFIG.pbkdf2Iterations, 
    SECURITY_CONFIG.keyLength, 
    SECURITY_CONFIG.digest
  );
}

// ==========================================
// API DE ENCRIPTAÇÃO
// ==========================================

/**
 * Encripta dados usando AES-256-GCM (v2).
 * Formato output: v2:salt:iv:ciphertext:authTag
 */
export async function encryptSensitiveData(plaintext: string): Promise<string> {
  if (!plaintext) return '';

  try {
    const salt = randomBytes(SECURITY_CONFIG.saltLength);
    const iv = randomBytes(SECURITY_CONFIG.ivLength);
    
    // Derivação da chave única para este dado
    const key = await deriveKeyPBKDF2(salt);
    
    const cipher = createCipheriv(SECURITY_CONFIG.algorithm, key, iv);
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return `v2:${salt.toString('hex')}:${iv.toString('hex')}:${encrypted}:${authTag.toString('hex')}`;
  } catch (error) {
    console.error('❌ Falha na encriptação:', error);
    throw new Error('Erro interno de segurança ao encriptar dados.');
  }
}

/**
 * Desencripta dados no formato v2 (AES-256-GCM). O antigo, em CBC, saiu a 29/12/2026: já não havia nada guardado nele.
 */
export async function decryptSensitiveData(encryptedData: string): Promise<string> {
  if (!encryptedData) return '';

  try {
    // === FORMATO V2 (AES-GCM) ===
    if (encryptedData.startsWith('v2:')) {
      const parts = encryptedData.split(':');
      if (parts.length !== 5) throw new Error('Formato v2 corrompido');
      
      const [, saltHex, ivHex, encrypted, authTagHex] = parts;
      
      const salt = Buffer.from(saltHex, 'hex');
      const iv = Buffer.from(ivHex, 'hex');
      const authTag = Buffer.from(authTagHex, 'hex');
      const key = await deriveKeyPBKDF2(salt);
      
      const decipher = createDecipheriv(SECURITY_CONFIG.algorithm, key, iv);
      decipher.setAuthTag(authTag);
      
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    }
    return ''; // Formato desconhecido
  } catch (error) {
    console.warn(`🔒 Falha na desencriptação (Dados corrompidos ou chave inválida).`);
    return ''; // Falha silenciosa segura
  }
}

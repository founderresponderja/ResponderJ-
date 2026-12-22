
/**
 * MIDDLEWARE DE SEGURANÇA AVANÇADA - RESPONDER JÁ
 * Implementa headers de segurança e validação de entrada (CSRF: ver origin-check.ts)
 */

import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import process from 'process';
import { Buffer } from 'buffer';

// Rate limiting store
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

// ✅ Função para limpar rate limiting durante desenvolvimento
export const clearRateLimit = () => {
  if (process.env.NODE_ENV === 'development') {
    rateLimitStore.clear();
    console.log('🔧 Rate limiting store cleared for development');
  }
};


// Cabeçalhos das respostas da API: só dados e ficheiros, nunca páginas (as páginas têm os seus em vercel.json).
export const securityHeaders = (_req: Request, res: Response, next: NextFunction) => {
  const headers: Record<string, string> = {
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  };
  for (const [name, value] of Object.entries(headers)) (res as any).setHeader(name, value);
  (res as any).removeHeader('X-Powered-By');
  next();
};

// Rate limiting middleware - HARDENED VERSION  
export const createRateLimit = (
  maxRequests: number, 
  windowMs: number, 
  skipSuccessful: boolean = false
) => {
  return (req: any, res: any, next: any) => {
    // ✅ EXCEPÇÃO PARA DESENVOLVIMENTO - evitar bloquear durante testes
    if (process.env.NODE_ENV === 'development') {
      // console.log(`🔧 Rate limit bypassed para desenvolvimento: ${req.method} ${req.path}`);
      return next();
    }
    
    // Usar múltiplos identificadores para prevenir bypass
    const clientId = (req.get('X-Forwarded-For')?.split(',')[0]?.trim() || req.ip) || 'unknown';
    const userAgent = req.get('User-Agent')?.substring(0, 50) || 'unknown';
    const sessionId = req.sessionID || 'anonymous';
    const key = `${clientId}:${req.path}:${Buffer.from(userAgent).toString('base64').substring(0, 10)}:${sessionId}`;
    const now = Date.now();
    
    if (!rateLimitStore.has(key)) {
      rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
      return next();
    }
    
    const entry = rateLimitStore.get(key)!;
    
    if (now > entry.resetTime) {
      entry.count = 1;
      entry.resetTime = now + windowMs;
      return next();
    }
    
    if (entry.count >= maxRequests) {
      // Log suspicious activity
      console.warn(`⚠️ Rate limit exceeded for IP ${clientId} on ${req.path}`);
      
      return res.status(429).json({ 
        message: 'Muitas tentativas. Tente novamente mais tarde.',
        retryAfter: Math.ceil((entry.resetTime - now) / 1000),
        code: 'RATE_LIMIT_EXCEEDED'
      });
    }
    
    entry.count++;
    
    // Track successful requests
    res.on('finish', () => {
      if (skipSuccessful && res.statusCode < 400) {
        entry.count = Math.max(0, entry.count - 1);
      }
    });
    
    next();
  };
};

// Input sanitization middleware
export const sanitizeInput = (req: any, res: any, next: any) => {
  const sanitizeValue = (value: any): any => {
    if (typeof value === 'string') {
      // Remove scripts maliciosos
      value = value.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
      
      // Remove event handlers
      value = value.replace(/on\w+\s*=\s*["\'][^"\']*["\']/gi, '');
      
      // Remove javascript: protocol
      value = value.replace(/javascript:/gi, '');
      
      // Trim excessive whitespace
      value = value.trim();
      
      return value;
    } else if (typeof value === 'object' && value !== null) {
      const sanitized: any = Array.isArray(value) ? [] : {};
      for (const key in value) {
        sanitized[key] = sanitizeValue(value[key]);
      }
      return sanitized;
    }
    
    return value;
  };

  if (req.body) {
    req.body = sanitizeValue(req.body);
  }

  if (req.query) {
    req.query = sanitizeValue(req.query);
  }

  if (req.params) {
    req.params = sanitizeValue(req.params);
  }

  next();
};

// SQL injection prevention middleware
// sqlInjectionProtection removido (falsos positivos; ver server/routes.ts).

// Helper functions for secure logging
const sanitizeUrl = (url: string): string => {
  // Remove query parameters that might contain sensitive data
  return url.split('?')[0].substring(0, 100);
};

const anonymizeIp = (ip: string): string => {
  // Anonymize last octet for IPv4, last 64 bits for IPv6
  if (ip.includes(':')) {
    // IPv6 - keep first 64 bits
    const parts = ip.split(':');
    return parts.slice(0, 4).join(':') + '::xxxx';
  } else {
    // IPv4 - anonymize last octet
    const parts = ip.split('.');
    return parts.slice(0, 3).join('.') + '.xxx';
  }
};

// Security logging middleware - SECURE VERSION
export const securityLogger = (req: any, res: any, next: any) => {
  const startTime = Date.now();
  const requestId = crypto.randomUUID();
  
  // Add request ID to headers for tracking
  res.setHeader('X-Request-ID', requestId);
  
  // Log request details - SECURE VERSION (GDPR compliant)
  const logData = {
    requestId,
    timestamp: new Date().toISOString(),
    method: req.method,
    url: sanitizeUrl(req.url),
    ip: anonymizeIp(req.ip || 'unknown'),
    userAgent: req.get('User-Agent')?.substring(0, 100) || 'unknown',
    referer: req.get('Referer') ? 'present' : 'none',
    sessionExists: !!req.sessionID,
    userAuthenticated: !!(req as any).user
  };

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const fullLogData = {
      ...logData,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      responseSize: res.get('Content-Length') ? 'present' : 'none'
    };

    // Log apenas eventos de segurança críticos (GDPR compliant)
    if (res.statusCode >= 400) {
      console.log('SECURITY ALERT:', JSON.stringify(fullLogData));
    }
  });

  next();
};

// Combined security middleware
export const applySecurity = (req: any, res: any, next: any) => {
  securityLogger(req, res, () => {
    securityHeaders(req, res, () => {
      sanitizeInput(req, res, () => {
        // RJ-1.6: a proteção CSRF passou para originCheck (middleware/origin-check.ts).
        next();
      });
    });
  });
};

// Endpoint specific rate limits
export const authRateLimit = createRateLimit(5, 15 * 60 * 1000); // 5 attempts per 15 minutes
export const apiRateLimit = createRateLimit(100, 60 * 1000); // 100 requests per minute
export const adminRateLimit = createRateLimit(50, 60 * 1000); // 50 requests per minute for admin
export const generateRateLimit = createRateLimit(30, 60 * 1000); // 30 generations per minute

/** Endereços do site, para os links dos emails. Só entram domínios nossos (responderja.com não é). */

import process from "process";

interface DomainConfig {
  domain: string;
  isMain: boolean;
  protocol: 'https' | 'http';
  environment: 'production' | 'development';
}

export class DomainManager {
  private static instance: DomainManager;
  private config: DomainConfig[];

  private constructor() {
    this.config = this.initializeDomains();
  }

  public static getInstance(): DomainManager {
    if (!DomainManager.instance) {
      DomainManager.instance = new DomainManager();
    }
    return DomainManager.instance;
  }

  private initializeDomains(): DomainConfig[] {
    const domains: DomainConfig[] = [];

    // 🎯 DOMÍNIOS OFICIAIS RESPONDER JÁ
    domains.push(
      {
        domain: 'responderja.pt',
        isMain: true,
        protocol: 'https',
        environment: 'production'
      }
    );

    // 🛠️ AMBIENTE DE DESENVOLVIMENTO
    if (process.env.NODE_ENV === 'development') {
      domains.push(
        {
          domain: 'localhost:5000',
          isMain: true,
          protocol: 'http',
          environment: 'development'
        },
        {
          domain: '127.0.0.1:5000',
          isMain: false,
          protocol: 'http',
          environment: 'development'
        }
      );
    }

    return domains;
  }

  /**
   * 🚀 Obtém o domínio principal baseado no ambiente
   */
  public getPrimaryDomain(): string {
    const mainDomain = this.config.find(d => d.isMain && d.environment === (process.env.NODE_ENV === 'development' ? 'development' : 'production'));
    return mainDomain ? `${mainDomain.protocol}://${mainDomain.domain}` : 'https://responderja.pt';
  }

  /**
   * 📧 Obtém o domínio para emails (sempre responderja.pt)
   */
  public getEmailDomain(): string {
    return 'responderja.pt';
  }

  /**
   * 🔗 Gera URL completa baseada no domínio atual
   */
  public buildURL(path: string, req?: any): string {
    let baseDomain = this.getPrimaryDomain();
    
    // Se temos uma request, usar o domínio da request
    if (req) {
      const host = req.get('host') || req.headers.host;
      const protocol = req.secure || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
      baseDomain = `${protocol}://${host}`;
    }
    
    return `${baseDomain}${path.startsWith('/') ? '' : '/'}${path}`;
  }
}

// 🚀 EXPORT SINGLETON PARA USO GLOBAL
export const domainManager = DomainManager.getInstance();
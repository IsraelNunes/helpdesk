#!/usr/bin/env node
/**
 * Freshdesk Ticket Downloader
 * Baixa apenas os tickets resolvidos e fechados da API do Freshdesk e salva em arquivo TXT formatado.
 */

import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';
import fs from 'fs';
import readline from 'readline';
import dotenv from 'dotenv';

// Carrega variáveis de ambiente do arquivo .env (se existir)
dotenv.config();

interface Ticket {
  id: number;
  subject?: string;
  status?: number;
  priority?: number;
  created_at?: string;
  updated_at?: string;
  description?: string;
  description_text?: string;
  requester?: {
    name?: string;
  };
  [key: string]: any;
}

interface RequestParams {
  page: number;
  per_page: number;
  include: string;
}

/**
 * Classe para download de tickets do Freshdesk.
 */
class FreshdeskDownloader {
  private domain: string;
  private apiKey: string;
  private baseUrl: string;
  private client: AxiosInstance;

  /**
   * Inicializa o downloader.
   *
   * @param domain - Domínio do Freshdesk (ex: minhaempresa.freshdesk.com)
   * @param apiKey - API Key do Freshdesk
   */
  constructor(domain: string, apiKey: string) {
    this.domain = domain.replace('https://', '').replace('http://', '');
    this.apiKey = apiKey;
    this.baseUrl = `https://${this.domain}/api/v2`;

    this.client = axios.create({
      baseURL: this.baseUrl,
      auth: {
        username: this.apiKey,
        password: 'X'
      },
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });
  }

  /**
   * Trata o rate limit da API do Freshdesk.
   *
   * @param response - Resposta da API
   */
  private async handleRateLimit(response: AxiosResponse): Promise<void> {
    if (response.status === 429) {
      const retryAfter = parseInt(response.headers['retry-after'] || '60', 10);
      console.log(`\n⚠️  Rate limit atingido. Aguardando ${retryAfter} segundos...`);
      await this.sleep(retryAfter * 1000);
    }
  }

  /**
   * Função auxiliar para sleep.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Faz uma requisição HTTP com tratamento de erros e rate limit.
   *
   * @param url - URL para requisição
   * @param params - Parâmetros da requisição
   * @returns Response object ou null em caso de erro
   */
  private async makeRequest(url: string, params?: RequestParams): Promise<AxiosResponse | null> {
    const maxRetries = 3;
    let retryCount = 0;

    while (retryCount < maxRetries) {
      try {
        const response = await this.client.get(url, { params });

        if (response.status === 429) {
          await this.handleRateLimit(response);
          retryCount++;
          continue;
        }

        if (response.status === 200) {
          return response;
        }

        console.log(`\n⚠️  Erro HTTP ${response.status}: ${response.statusText}`);
        retryCount++;
        await this.sleep(2000);

      } catch (error: any) {
        if (error.response) {
          if (error.response.status === 401) {
            console.log('\n❌ Erro de autenticação. Verifique sua API Key.');
            return null;
          }

          if (error.response.status === 404) {
            console.log('\n❌ Endpoint não encontrado. Verifique o domínio.');
            return null;
          }

          if (error.response.status === 429) {
            await this.handleRateLimit(error.response);
            retryCount++;
            continue;
          }

          console.log(`\n⚠️  Erro HTTP ${error.response.status}: ${error.response.data}`);
        } else if (error.code === 'ECONNABORTED') {
          console.log('\n⚠️  Timeout na requisição. Tentando novamente...');
        } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
          console.log('\n⚠️  Erro de conexão. Tentando novamente...');
        } else {
          console.log(`\n❌ Erro inesperado: ${error.message}`);
          return null;
        }

        retryCount++;
        await this.sleep(2000);
      }
    }

    console.log(`\n❌ Falha após ${maxRetries} tentativas.`);
    return null;
  }

  /**
   * Baixa apenas os tickets resolvidos e fechados do Freshdesk.
   *
   * @returns Lista com tickets resolvidos/fechados
   */
  async getAllTickets(): Promise<Ticket[]> {
    console.log('🔄 Iniciando download dos tickets resolvidos...\n');

    // Baixa apenas tickets resolvidos e fechados
    const resolvedTickets = await this.getResolvedTickets();
    console.log(`\n✓ ${resolvedTickets.length} tickets resolvidos/fechados baixados`);

    return resolvedTickets;
  }

  /**
   * Baixa tickets resolvidos e fechados usando filtro por data.
   */
  private async getResolvedTickets(): Promise<Ticket[]> {
    const tickets: Ticket[] = [];
    let page = 1;
    const perPage = 100;

    // Data de 5 anos atrás para pegar todos os tickets
    const updatedSince = new Date();
    updatedSince.setFullYear(updatedSince.getFullYear() - 5);
    const updatedSinceStr = updatedSince.toISOString();

    while (true) {
      process.stdout.write(`  Página ${page}... `);

      const url = '/tickets';
      const params: any = {
        page,
        per_page: perPage,
        include: 'requester,stats',
        updated_since: updatedSinceStr,
        order_by: 'updated_at',
        order_type: 'desc'
      };

      const response = await this.makeRequest(url, params);

      if (response === null) {
        console.log('❌');
        break;
      }

      const pageTickets: Ticket[] = response.data;

      if (!pageTickets || pageTickets.length === 0) {
        console.log('✓');
        break;
      }

      // Filtra apenas tickets resolvidos (status 4) e fechados (status 5)
      const resolvedOnly = pageTickets.filter(t => t.status === 4 || t.status === 5);
      tickets.push(...resolvedOnly);

      console.log(`✓ (${resolvedOnly.length}/${pageTickets.length})`);

      if (pageTickets.length < perPage) {
        break;
      }

      page++;
      await this.sleep(500);
    }

    return tickets;
  }

  /**
   * Formata um ticket para texto legível.
   *
   * @param ticket - Dicionário com dados do ticket
   * @returns String formatada
   */
  formatTicketToText(ticket: Ticket): string {
    // Mapeia status numéricos para texto
    const statusMap: Record<number, string> = {
      2: 'Aberto',
      3: 'Pendente',
      4: 'Resolvido',
      5: 'Fechado',
      6: 'Aguardando Cliente',
      7: 'Aguardando Terceiros'
    };

    // Mapeia prioridades numéricas para texto
    const priorityMap: Record<number, string> = {
      1: 'Baixa',
      2: 'Média',
      3: 'Alta',
      4: 'Urgente'
    };

    // Extrai informações
    const ticketId = ticket.id || 'N/A';
    const subject = ticket.subject || 'Sem assunto';
    const status = statusMap[ticket.status || 0] || `Status ${ticket.status}`;
    const priority = priorityMap[ticket.priority || 0] || `Prioridade ${ticket.priority}`;

    // Formata datas
    const createdAt = ticket.created_at || '';
    const updatedAt = ticket.updated_at || '';

    let createdDate: string;
    let updatedDate: string;

    try {
      createdDate = new Date(createdAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      createdDate = createdAt;
    }

    try {
      updatedDate = new Date(updatedAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      updatedDate = updatedAt;
    }

    // Descrição (remove HTML se existir)
    let description = ticket.description_text || ticket.description || 'Sem descrição';
    if (description) {
      description = description.trim();
    }

    // Nome do solicitante
    let requesterName = 'N/A';
    if (ticket.requester && ticket.requester.name) {
      requesterName = ticket.requester.name;
    }

    // Formata o ticket
    const formatted = `
${'='.repeat(80)}
TICKET #${ticketId}
${'='.repeat(80)}

Assunto: ${subject}
Status: ${status}
Prioridade: ${priority}
Solicitante: ${requesterName}

Data de Criação: ${createdDate}
Data de Atualização: ${updatedDate}

Descrição:
${'-'.repeat(80)}
${description}
${'-'.repeat(80)}
`;
    return formatted;
  }

  /**
   * Salva os tickets em um arquivo TXT formatado.
   *
   * @param tickets - Lista de tickets
   * @param filename - Nome do arquivo de saída
   */
  saveTicketsToFile(tickets: Ticket[], filename: string = 'tickets.txt'): void {
    console.log(`\n💾 Salvando ${tickets.length} tickets em '${filename}'...`);

    try {
      const stream = fs.createWriteStream(filename, { encoding: 'utf-8' });

      // Cabeçalho do arquivo
      const now = new Date().toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      stream.write(`
${'#'.repeat(80)}
# TICKETS DO FRESHDESK
# Total de tickets: ${tickets.length}
# Data de exportação: ${now}
${'#'.repeat(80)}

`);

      // Escreve cada ticket
      tickets.forEach((ticket, index) => {
        stream.write(this.formatTicketToText(ticket));

        // Adiciona separador entre tickets (exceto no último)
        if (index < tickets.length - 1) {
          stream.write('\n\n');
        }
      });

      // Rodapé
      stream.write(`\n\n${'#'.repeat(80)}\n`);
      stream.write(`# FIM DO ARQUIVO - ${tickets.length} tickets exportados\n`);
      stream.write(`${'#'.repeat(80)}\n`);

      stream.end();

      console.log('✅ Arquivo salvo com sucesso!');

    } catch (error: any) {
      console.log(`❌ Erro ao salvar arquivo: ${error.message}`);
      process.exit(1);
    }
  }
}

/**
 * Obtém as credenciais do Freshdesk (via variáveis de ambiente ou input).
 *
 * @returns Tupla [domain, apiKey]
 */
async function getCredentials(): Promise<[string, string]> {
  // Tenta obter das variáveis de ambiente
  let domain = process.env.FRESHDESK_DOMAIN;
  let apiKey = process.env.FRESHDESK_API_KEY;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = (query: string): Promise<string> => {
    return new Promise(resolve => rl.question(query, resolve));
  };

  try {
    // Se não encontrou, solicita ao usuário
    if (!domain) {
      console.log('🔐 Credenciais do Freshdesk');
      console.log('-'.repeat(40));
      domain = await question('Domínio (ex: minhaempresa.freshdesk.com): ');
      domain = domain.trim();
    }

    if (!apiKey) {
      apiKey = await question('API Key: ');
      apiKey = apiKey.trim();
    }

    rl.close();

    // Valida
    if (!domain || !apiKey) {
      console.log('❌ Domínio e API Key são obrigatórios!');
      process.exit(1);
    }

    return [domain, apiKey];
  } finally {
    rl.close();
  }
}

/**
 * Função principal.
 */
async function main(): Promise<void> {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║         FRESHDESK TICKET DOWNLOADER                          ║
║      Baixa tickets resolvidos e salva em arquivo TXT         ║
╚══════════════════════════════════════════════════════════════╝
`);

  // Obtém credenciais
  const [domain, apiKey] = await getCredentials();

  // Inicializa o downloader
  const downloader = new FreshdeskDownloader(domain, apiKey);

  // Baixa todos os tickets
  const tickets = await downloader.getAllTickets();

  if (!tickets || tickets.length === 0) {
    console.log('\n⚠️  Nenhum ticket encontrado ou erro no download.');
    process.exit(1);
  }

  console.log(`\n✅ Total de ${tickets.length} tickets baixados com sucesso!`);

  // Gera nome do arquivo com timestamp
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '_');
  const filename = `freshdesk_tickets_${timestamp}.txt`;

  // Salva em arquivo
  downloader.saveTicketsToFile(tickets, filename);

  console.log('\n🎉 Processo concluído!');
  console.log(`📄 Arquivo: ${filename}`);
  console.log(`📊 Total de tickets: ${tickets.length}`);
}

// Executa o programa
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: Error) => {
    if (error.message === 'canceled') {
      console.log('\n\n⚠️  Operação cancelada pelo usuário.');
      process.exit(0);
    } else {
      console.log(`\n❌ Erro fatal: ${error.message}`);
      process.exit(1);
    }
  });

  // Trata Ctrl+C
  process.on('SIGINT', () => {
    console.log('\n\n⚠️  Operação cancelada pelo usuário.');
    process.exit(0);
  });
}

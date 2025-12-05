# Freshdesk Ticket Downloader (TypeScript)

Aplicação em TypeScript/Node.js que baixa todos os tickets (abertos e fechados) da API do Freshdesk e salva em arquivo TXT formatado.

## Funcionalidades

- Baixa todos os tickets do Freshdesk com paginação automática
- Trata rate limit da API do Freshdesk automaticamente
- Suporta autenticação via variáveis de ambiente ou input interativo
- Formata e salva tickets em arquivo TXT legível
- Inclui informações do solicitante e estatísticas
- Tratamento robusto de erros e retry automático

## Requisitos

- Node.js 18+ ou superior
- npm ou yarn
- Conta do Freshdesk com API Key

## Instalação

1. Instale as dependências:

```bash
npm install
```

## Configuração

### Opção 1: Variáveis de Ambiente (Recomendado)

Crie um arquivo `.env` na raiz do projeto:

```env
FRESHDESK_DOMAIN=minhaempresa.freshdesk.com
FRESHDESK_API_KEY=sua_api_key_aqui
```

### Opção 2: Input Interativo

Se não configurar as variáveis de ambiente, o programa solicitará as credenciais durante a execução.

## Como Obter a API Key do Freshdesk

1. Faça login na sua conta do Freshdesk
2. Vá em **Profile Settings** (Configurações do Perfil)
3. A API Key estará na seção **Your API Key**

## Uso

### Desenvolvimento (com ts-node)

```bash
npm run dev
```

### Produção (compilado)

```bash
# Compilar
npm run build

# Executar
npm start
```

### Ou executar diretamente o arquivo compilado

```bash
node dist/index.js
```

## Estrutura do Projeto

```
.
├── src/
│   └── index.ts          # Código principal em TypeScript
├── dist/                 # Código JavaScript compilado
├── .env                  # Variáveis de ambiente (não commitado)
├── .env.example          # Exemplo de variáveis de ambiente
├── package.json          # Dependências e scripts
├── tsconfig.json         # Configuração do TypeScript
└── README-TS.md          # Este arquivo
```

## Saída

O programa gera um arquivo `freshdesk_tickets_YYYYMMDD_HHMMSS.txt` contendo:

- Cabeçalho com total de tickets e data de exportação
- Cada ticket formatado com:
  - ID do ticket
  - Assunto
  - Status (Aberto, Pendente, Resolvido, etc.)
  - Prioridade (Baixa, Média, Alta, Urgente)
  - Nome do solicitante
  - Data de criação e atualização
  - Descrição completa

## Scripts Disponíveis

- `npm run dev` - Executa o código TypeScript diretamente com ts-node
- `npm run build` - Compila o TypeScript para JavaScript
- `npm start` - Executa o código compilado
- `npm run clean` - Remove a pasta dist

## Diferenças da Versão Python

A versão TypeScript mantém todas as funcionalidades da versão Python, com as seguintes adaptações:

- Uso de `axios` em vez de `requests`
- Uso de `readline` para input interativo
- Sistema de módulos ES6
- Tipos estáticos do TypeScript para maior segurança

## Tratamento de Erros

O programa trata automaticamente:

- Rate limiting da API (espera o tempo especificado no header `Retry-After`)
- Erros de autenticação (401)
- Endpoints não encontrados (404)
- Timeouts de conexão
- Erros de rede
- Retry automático (até 3 tentativas)

## Licença

MIT

## Autor

Adaptado da versão Python original

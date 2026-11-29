# Luna

[![CI](https://github.com/GuilhermeFelix95/lunacode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/GuilhermeFelix95/lunacode/actions/workflows/ci.yml)
[![Licença Apache-2.0](https://img.shields.io/badge/licen%C3%A7a-Apache--2.0-blue.svg)](LICENSE)

**Luna é um ambiente de desenvolvimento agentivo (ADE) para usar, em uma interface gráfica, as CLIs de programação que você já tem instaladas.** Você conversa com Claude Code, Codex, OpenCode ou Antigravity lado a lado, acompanha alterações e aprovações, e continua usando as sessões e os logins nativos de cada ferramenta.

Luna é um orquestrador de CLIs, não substitui essas ferramentas e não é um provedor de modelos de IA.

> **Estado do projeto:** o código do aplicativo declara a versão `1.0.0`, mas ainda não há uma release nem instaladores publicados. Consulte [Releases](https://github.com/GuilhermeFelix95/lunacode/releases) para verificar a disponibilidade atual. Os pacotes de macOS e Linux serão experimentais.

## O que você pode fazer

- Abrir sessões paralelas com as CLIs compatíveis e continuar o histórico nativo de cada uma.
- Acompanhar pedidos de permissão, revisar diffs e usar o explorador de arquivos, editor e ferramentas Git.
- Delegar tarefas entre agentes com o Orquestrador e visualizar páginas HTML produzidas por agentes no painel Luna Visuals.
- Usar os painéis Browser e Computer Use para tarefas assistidas. Computer Use é um recurso do Luna para Windows, com indicador visível, botão **Stop** e atalho `Ctrl+Alt+Esc`.
- Criar plugins para temas, comandos, itens de status e painéis próprios.
- Verificar atualizações manualmente em **Configurações → Geral**. Essa ação consulta as GitHub Releases; o Luna não procura atualizações automaticamente ao iniciar.

## CLIs compatíveis

| CLI         | Executável detectado | Como o Luna encontra |
| ----------- | -------------------- | -------------------- |
| Claude Code | `claude`             | No `PATH` do usuário |
| Codex       | `codex`              | No `PATH` do usuário |
| OpenCode    | `opencode`           | No `PATH` do usuário |
| Antigravity | `agy`                | No `PATH` do usuário |

Instale, autentique e atualize cada CLI conforme as instruções do seu fornecedor. O Luna só detecta executáveis no `PATH`; ele não instala CLIs nem configura seus logins. Os modos de permissão oferecidos no Luna refletem o que cada CLI suporta.

## Baixar e instalar

Quando uma versão for publicada, os instaladores estarão na página de [Releases](https://github.com/GuilhermeFelix95/lunacode/releases). O workflow de release cria estes pacotes ao publicar uma tag `v*`:

| Plataforma        | Pacotes       | Estado                                            |
| ----------------- | ------------- | ------------------------------------------------- |
| Windows x64       | NSIS          | Plataforma principal                              |
| Linux x64         | AppImage, deb | Experimental                                      |
| macOS arm64 e x64 | dmg, zip      | Experimental; sem assinatura ou notarização Apple |

Ainda não há release publicada para baixar. Builds de macOS sem assinatura Apple podem exibir avisos de segurança do sistema. O recurso Computer Use está disponível somente no Windows. Para executar a versão de desenvolvimento, siga [Executar a partir do código-fonte](#executar-a-partir-do-código-fonte).

## Executar a partir do código-fonte

O desenvolvimento e a plataforma principal são Windows. Os pacotes de macOS e Linux são experimentais e não indicam suporte completo a esses sistemas. Você precisa de:

- Windows;
- [Node.js 20 ou posterior](https://nodejs.org/);
- [pnpm 12.15.0](https://pnpm.io/installation) (versão definida no projeto);
- Git para clonar o repositório;
- pelo menos uma CLI compatível instalada e autenticada para iniciar uma sessão de agente.

```powershell
git clone https://github.com/GuilhermeFelix95/lunacode.git
cd lunacode
pnpm install
pnpm --filter @luna/app dev
```

Para gerar um instalador Windows local:

```powershell
pnpm --filter @luna/app dist:win
```

O artefato NSIS é gerado em `app/dist/`. Builds locais são para desenvolvimento e não representam uma release oficial.

## Documentação

### Guias de uso

- [Browser para agentes](docs/browser.md)
- [Computer Use](docs/computer-use.md)
- [Fila de mensagens](docs/message-queue.md)
- [Permissões do OpenCode](docs/opencode-permissions.md)
- [Como criar plugins](docs/plugins.md)
- [Luna Visuals](docs/visuals.md)
- [Exemplos de plugins](examples/plugins/AGENTS.md)

### Referências de interface

- [Fundamentos visuais](docs/design/foundations.md)
- [Componentes](docs/design/components.md)
- [Mockups de design](docs/design/mockups/README.md)

## Privacidade e segurança

- O Luna não lê, guarda, copia ou encaminha credenciais, tokens ou chaves de API. A autenticação ocorre na própria CLI; o Luna apenas consulta o estado quando possível.
- O Luna reutiliza o histórico nativo de cada CLI. Preferências e dados de recursos próprios, como plugins e páginas do Luna Visuals, ficam na pasta local de dados do Luna.
- Telemetria está desativada. A única consulta de serviço embutida é a verificação de atualizações iniciada por você, que consulta GitHub Releases. As sessões e o acesso à rede das CLIs continuam sob controle das próprias ferramentas.
- Plugins com código executam com as permissões da sua conta. Instale somente plugins em que você confia; consulte [o guia de plugins](docs/plugins.md) antes de criar ou instalar um.
- Computer Use pode controlar aplicativos do Windows. Enquanto estiver ativo, o Luna mostra uma borda e um botão para interromper a ação.

## Contribuir

Contribuições são bem-vindas: relatos de bugs, melhorias, documentação, testes e novos adaptadores. Leia o [guia de contribuição](CONTRIBUTING.md) para preparar o ambiente, executar as verificações e enviar um pull request.

## Licença

O código do Luna é distribuído sob a licença [Apache-2.0](LICENSE). Os assets da temática opcional GTA VI são exceção e têm os direitos descritos em [NOTICE](NOTICE); não fazem parte da concessão Apache-2.0.

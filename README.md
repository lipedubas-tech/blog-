# Fel.dubas

Arquivo de ideias para daqui 50 anos algum robô ou parente meu achar, com um ateliê privado. A paisagem abre o arquivo público. Cada escrito pode responder a outros escritos, receber anotações e ganhar novas revisões. O autor escolhe quais versões ficam visíveis.

## Abrir no computador

Use Node.js 24.15 ou superior da série 24, npm e um terminal na raiz do projeto. Execute `npm ci` e `npm run build`. Copie `.env.example` para `.env`, configure a conta conforme o guia e execute `npm start`. A leitura abre em `http://localhost:4322/` e o ateliê em `http://localhost:4322/admin/`. Sem conta configurada, o servidor recusa o acesso administrativo.

O repositório contém a interface, os testes e a [edição solar da página inicial](design/IDENTIDADE-VISUAL.md). O acervo começa vazio. O banco editorial e os backups ficam em armazenamento privado.

- [Colocar na internet e abrir no celular (Railway, gratuito)](docs/HOSPEDAGEM.md)
- [Operação, configuração e recuperação](docs/OPERACAO.md)
- [Decisões técnicas, serviços e limites](docs/DECISOES.md)
- [Implementação, testes e pendências para lançamento](docs/RELATORIO.md)
- [Especificação original](REQUIREMENTS.md)

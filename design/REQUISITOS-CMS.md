# Requisitos obrigatórios: CMS pessoal

O blog deve ser completamente editável pelo proprietário, sem alterações manuais de código para operações editoriais e de configuração previstas.

## Escopo
- Editor visual de páginas por blocos, com inserção, remoção, reordenação e pré-visualização responsiva.
- CRUD de artigos, notas, categorias, páginas, menus e mídia.
- Configuração de cores, fontes, logotipo, texturas, espaçamentos, alinhamentos, capas, animações e composição.
- Rascunhos privados, publicação, histórico de versões, restauração e agendamento (dependente de serviço de execução).
- Editor de texto rico e Markdown, referências, notas de rodapé e imagens.
- Painel responsivo para celular, tablet e desktop.

## Arquitetura proposta, não implementada
Separar conteúdo, configuração visual e componentes. Astro e GitHub Pages para publicação estática; painel autenticado e backend seguro para operações de escrita no GitHub. Avaliar CMS existente versus painel próprio antes de implementar. Não expor tokens no frontend. Rascunhos privados não podem entrar no repositório público nem no build público. Publicação dispara build/deploy e mostra status real. Manter exportação e portabilidade.

## Critérios de aceitação
O proprietário consegue alterar a identidade visual, reorganizar a home, criar páginas e publicar artigos sem tocar no código. Alterações são persistentes, reversíveis e visíveis após deploy bem-sucedido. Funcionalidades novas fora dos blocos existentes podem exigir desenvolvimento. Verificar custos e limites de autenticação, armazenamento e agendamento antes de escolher serviços.

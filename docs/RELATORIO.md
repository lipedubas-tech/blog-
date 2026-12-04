# Relatório de implementação e aceite

Status em 1º de dezembro de 2026: implementação em branch de revisão, com verificação local e CI. O lançamento em produção e o aceite editorial continuam pendentes. A edição solar da abertura incorpora recortes das referências fornecidas. Os escritos usados nos ensaios automatizados são fictícios e os bancos correspondentes são temporários.

## Cobertura do roteiro e dos critérios

| Frente | Implementação e evidência | Limite de aceite |
|---|---|---|
| Arquitetura e dependências | [Decisões](DECISOES.md) registra quotas, licenças verificadas, ameaças e desvios. A aplicação inicia com credenciais ausentes e o acesso privado é recusado. | Host definitivo, volume privado e política de logs precisam ser identificados. |
| Autenticação e privacidade | Login real com senha, revogação, autorização por sessão e origem. Testes cobrem anônimo, expiração, conflito de revisão, ausência de rascunhos na projeção publicada, mídia retirada e links para nós privados. | O contrato GitHub OAuth foi testado com respostas controladas. Falta conexão de uma OAuth App real. |
| Edição e design | Escritos, mídia privada, edição por blocos, ordem, modelos, autosave, prévias, desfazer/refazer, histórico, restauração, agendamento, compartilhamento seletivo, design global versionado e publicação explícita. E2E cria e lê um ensaio, monta uma galeria com upload e reutiliza um modelo. | A liberdade visual cobre os controles descritos no guia. Novos tipos de componente exigem desenvolvimento. Validação estética final cabe ao proprietário. |
| Leitura e rede | Gravura responsiva, reação ao apontador, alternativa por botão, tema de leitura, modo imersivo, notas, fonte ajustável, assuntos, pesquisa, grafos global e local, backlinks, texto alternativo ao mapa e IDs estáveis. E2E percorre fragmentos e abre um componente pelo teclado. | A leitura dos textos requer JavaScript e a API online. O ensaio de responsividade usou Chromium emulado. |
| Comunidade | Comentários, respostas, anotações, denúncias, remoção, bloqueio e métricas agregadas. O teste SMTP de integração abre conexão TLS, envia a confirmação, confirma por POST, envia uma carta, verifica deduplicação, cancela e testa contato. | Nenhum destinatário externo participou. Entregabilidade de produção, configuração do remetente e tratamento de solicitações de privacidade precisam ser verificados. |
| Experimentos e IA | Registro versionado, importação declarativa revisada, renderização restrita, simulação paramétrica e modelos reutilizáveis. O teste do adaptador confirma que a autorização é obrigatória e só o trecho selecionado segue para o provedor. | Nenhuma chamada a modelo comercial foi necessária. Qualidade de resposta e fontes dependem do provedor autorizado; o editor permite revisar antes de aplicar. |
| Continuidade e deploy | Backup diário criptografado, validação de integridade, restauração em outro arquivo, exportação de mídia e texto e instruções de sucessão. Workflows separados de CI e publicação manual no Pages. | O ensaio de backup e restauração usou dados temporários. Falta verificar retenção externa no host permanente e executar o primeiro deploy integrado. |

## Verificações da implementação inicial

| Comando ou inspeção | Resultado |
|---|---|
| `npm run lint` | Passou. |
| `npm test` | 12 testes aprovados. Incluem autorização, publicação e isolamento, concorrência, moderação, agendamento, backup/restauração, SMTP/TLS e contratos de OAuth/IA. |
| `npm run build` | Artefato Astro estático gerado em `dist/`. O pacote público foi conferido por lista de recursos permitidos. |
| `npm run e2e` | 9 cenários aprovados: três percursos editoriais repetidos em desktop (1440 × 900), celular (390 × 844) e tablet (820 × 1180). |
| `npm audit --json` | 0 vulnerabilidades conhecidas reportadas nas dependências instaladas neste ensaio. |
| Inspeção visual | A abertura exibe o título sobre a paisagem original, o menu fixo e a passagem para o arquivo. Verificaram-se o estado vazio sem publicações, leitura em sessão anônima e ausência de rolagem horizontal nos percursos de leitura e edição. |
| GitHub Actions | A primeira execução do PR concluiu com sucesso. O histórico de checks do PR identifica o commit de cada execução. |
| GitHub Pages | Workflow preparado com verificação de CORS, leitura pública e recusa de acesso anônimo à API privada. Sem deploy de produção confirmado. |

## O que falta para o lançamento

Hospedar o processo Node em origem HTTPS com disco persistente e cópia externa criptografada. Configurar a conta do autor e as integrações que ele escolher, verificar e-mail e OAuth de ponta a ponta com suas contas reais e definir o contato operacional para moderação e privacidade. Rever a licença de reutilização, a política publicada e a identidade visual com o proprietário. Depois da revisão da branch, executar o fluxo manual de Pages e verificar leitura, retirada, revogação e recuperação nas origens finais.

O procedimento completo está no [guia de operação](OPERACAO.md). O [PR de implementação](https://github.com/lipedubas-tech/blog-/pull/1) reúne os commits e resultados de CI.

## Revisão da edição solar

O ensaio visual local exercitou a página no Chrome com janelas de 1440 × 900, 820 × 1180, 390 × 844 e 320 × 690. A inspeção usou o endereço local da prévia, com acervo vazio, três escritos fictícios e uma resposta controlada com 64 nós. A revisão percorreu o recorte lunar, a lupa dos tigres, o filtro por assunto, o atalho do celular e o retorno da leitura ao mapa. Nas quatro larguras, os tigres conservaram a proporção original e os nós permaneceram acessíveis. O texto e as fotos privadas do autor ficam fora do ensaio.

O Playwright do projeto repete os percursos de leitura com o build Astro e bancos SQLite temporários. A suíte da paisagem verifica o tamanho de imagem escolhido pelo navegador, o carregamento sob demanda da lupa, o retorno de foco, a navegação por toque e o movimento reduzido. Também verifica a capa, a ordem, o rótulo da rede e a opção estática gravados no ateliê. O percurso da rede verifica o foco no título do escrito, o retorno do marcador em ocre ao título da Constelação e a abertura de um nó por teclado ou toque. O teste do pacote confere os caminhos individuais dos recursos públicos.

[Capturas de desktop e celular, referências e crítica da composição](../design/IDENTIDADE-VISUAL.md).

O workflow de verificação também guarda a interface Astro compilada no artefato `previa-de-leitura`, disponível por sete dias após a execução.

Na revisão do Arquivo, o ensaio local no Chrome mediu o grupo ocre em 576 × 806 px na janela de 1440 × 900 e em 390 × 546 px na de 390 × 844. As janelas de 820 e 320 px também conservaram as proporções e as patas da pintura. A pesquisa recebeu foco pelo atalho e abriu o escrito correspondente. Foram verificadas a transição durante o anoitecer, a inversão antes de terminar, a troca com a busca preenchida e a aplicação imediata do tema com movimento reduzido.

A revisão seguinte acompanhou as posições dos dois discos, a passagem do sol atrás da serra, o amanhecer e a inversão a meio caminho. No celular de 390 px, o centro do sol atravessou a metade da altura da paisagem durante o pôr do sol. O percurso foi verificado em quatro larguras com teclado e toque emulado. A gravação contém dois acionamentos na página executável. [Ver o anoitecer e o amanhecer](dia-e-noite.mp4).

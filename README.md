# ICANT — versão independente sem Blob

Esta versão não usa Vercel Blob, Firebase, banco externo, variáveis de ambiente ou serviço de login.

## Publicação

1. Envie todo o conteúdo desta pasta para a raiz de um repositório novo.
2. Importe o repositório na Vercel ou publique em qualquer hospedagem estática.
3. A loja abre normalmente, inclusive com zero produtos.
4. O painel fica em `/admin/`.

## Primeiro acesso ao painel

Abra `/admin/`, informe nome, e-mail e crie uma senha com pelo menos 10 caracteres. O acesso fica salvo somente no navegador usado na ativação.

## Como publicar alterações do painel

Sem banco ou servidor persistente, um site estático não consegue alterar sozinho os arquivos hospedados.

1. Faça as alterações no painel.
2. Abra **Segurança**.
3. Clique em **Exportar store.json**.
4. Substitua `assets/data/store.json` no repositório pelo arquivo exportado.
5. Faça um novo deploy.

A prévia da loja muda imediatamente no mesmo navegador. Depois do deploy do `store.json`, as mudanças aparecem para todos.

## Mídia

- Imagens compatíveis com o navegador são reduzidas e convertidas para WebP no próprio navegador.
- MP4 e WebM normalmente funcionam diretamente.
- HEIC/HEIF, AVI, MKV e alguns MOV podem ser armazenados, mas um navegador estático não consegue garantir conversão universal sem um conversor no servidor.
- Ao exportar, as mídias locais são incorporadas ao `store.json` quando possível. Vídeos grandes podem deixar o arquivo muito pesado.

## Limitação importante

Pedidos são encaminhados pelo WhatsApp. Sem banco compartilhado, o painel não recebe automaticamente pedidos feitos em outros aparelhos. Para pedidos centralizados, estoque em tempo real e edição publicada instantaneamente, será necessário futuramente um banco ou servidor persistente.

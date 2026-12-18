/* Configuração pré-definida da recolha.
   Com estes dois valores preenchidos, qualquer aparelho que abra a app já envia
   as respostas para a Google Sheet e as gravações para o Drive, sem configurar nada.

   ATENÇÃO: este ficheiro é público (repositório e site). A chave de recolha não é
   um segredo: vai em todas as ligações enviadas aos participantes e só permite
   ACRESCENTAR respostas. A chave de LEITURA nunca se escreve aqui. */
window.CONFIG = {
  url: '',    // endereço /exec da app web do Apps Script
  chave: ''   // CHAVE_RECOLHA definida no Code.gs
};

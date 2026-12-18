/* Configuração pré-definida da recolha.
   Com estes dois valores preenchidos, qualquer aparelho que abra a app já envia
   as respostas para a Google Sheet e as gravações para o Drive, sem configurar nada.

   ATENÇÃO: este ficheiro é público (repositório e site). A chave de recolha não é
   um segredo: vai em todas as ligações enviadas aos participantes e só permite
   ACRESCENTAR respostas. A chave de LEITURA nunca se escreve aqui. */
window.CONFIG = {
  url: 'https://script.google.com/macros/s/AKfycbzWn6J7SxpEIdberDv5kweWjNiA2zfUEaOH3wcpJL_hVi9iBJChnjDZR3-y72nAdVW-/exec',    // endereço /exec da app web do Apps Script
  chave: 'recolha-7Kq2'   // CHAVE_RECOLHA definida no Code.gs
};

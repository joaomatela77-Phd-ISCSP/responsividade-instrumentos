// Gera analise/banco_v5.json a partir de js/dados.js (correr: node ferramentas/exportar_banco.js)
const fs = require('fs'), path = require('path');
global.window = {};
require(path.join(__dirname, '..', 'js', 'dados.js'));
fs.writeFileSync(path.join(__dirname, '..', 'analise', 'banco_v5.json'), JSON.stringify(window.BANCO, null, 1));
console.log('analise/banco_v5.json atualizado');

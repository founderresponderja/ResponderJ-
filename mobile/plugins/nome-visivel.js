// Nome que aparece por baixo do ícone, com acento: «Responder Já».
//
// Porquê: o "name" do app.json tem de ficar sem acento («Responder Ja»). O EAS CLI
// (eas-cli 28, com @expo/config-plugins 55) calcula o nome do alvo Xcode cortando o «á»
// («ResponderJ»), enquanto o Expo SDK 58, nos servidores do EAS, o converte em «a»
// («ResponderJa»). Com acento a compilação iOS falhava com
// "Could not find target 'ResponderJ' in project.pbxproj". Sem acento os dois dão «ResponderJa».
// No iPhone o nome visível vem de ios.infoPlist.CFBundleDisplayName (app.json); no Android
// este plugin repõe o app_name.
const NOME_VISIVEL = "Responder Já";

module.exports = function withNomeVisivel(config) {
  // Carregado aqui dentro para os testes do servidor poderem ler NOME_VISIVEL sem as dependências da app.
  const { withStringsXml, AndroidConfig } = require("expo/config-plugins");
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: "app_name", translatable: "false" }, _: NOME_VISIVEL }],
      cfg.modResults,
    );
    return cfg;
  });
};
module.exports.NOME_VISIVEL = NOME_VISIVEL;

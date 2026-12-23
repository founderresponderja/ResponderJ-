// Por cima do app.json: o ficheiro do Firebase (notificações no Android) está guardado na Expo, na variável
// GOOGLE_SERVICES_JSON, e só existe durante a compilação. Sem ele, a configuração é a do app.json.
module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return googleServicesFile ? { ...config, android: { ...config.android, googleServicesFile } } : config;
};

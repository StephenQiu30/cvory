const { OAuthService } = require('../dist/modules/auth/oauth.service');

module.exports = function installProviderFixture(app) {
  for (const key of ['GITHUB', 'GOOGLE']) {
    process.env[key + '_CLIENT_ID'] = 'fixture';
    process.env[key + '_CLIENT_SECRET'] = 'fixture-secret';
  }
  app.get(OAuthService).profile = async (provider, code) => ({
    identity: provider + ':' + code,
    email: code + '@example.org',
  });
};

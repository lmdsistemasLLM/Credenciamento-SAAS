const licenseRoutes = require('./routes/licenseRoutes');
const licenseMiddleware = require('./middleware/licenseMiddleware');
const licenseValidationService = require('./services/licenseValidationService');

const initializeLicenseModule = async () => {
  return licenseValidationService.initialize();
};

module.exports = {
  initializeLicenseModule,
  licenseMiddleware,
  licenseRoutes
};

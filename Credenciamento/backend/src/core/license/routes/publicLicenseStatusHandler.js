const asyncHandler = require('../../../shared/http/asyncHandler');
const licenseController = require('../controllers/licenseController');

module.exports = asyncHandler(licenseController.getPublicStatus);

const {auth} = require('../middleware/auth');
const {adminCheck} = require('../middleware/adminCheck');
const {scope} = require('../middleware/scope');
const { Hono } = require("hono");
const { addMeter ,getMeter} = require("../../../adapters/controllers/meterController");

const appMeter = new Hono()


appMeter.post('/add-meter', auth, adminCheck, scope, addMeter)

appMeter.get('/get-meter', auth, adminCheck, scope, getMeter)

module.exports = appMeter
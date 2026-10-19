const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./auth.controller');

const router = Router();

router.post('/login', controller.login);
router.post('/logout', authJwt, controller.logout);
router.get('/me', authJwt, controller.me);

module.exports = router;

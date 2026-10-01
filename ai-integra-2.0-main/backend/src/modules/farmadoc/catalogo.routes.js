const { Router } = require('express');
const { requierePermiso } = require('./farmadoc.permisos');
const c = require('./catalogo.controller');

const router = Router();

router.get('/categorias', requierePermiso('catalogo_insumos', 'ver'), c.listarCategorias);
router.get('/insumos', requierePermiso('catalogo_insumos', 'ver'), c.listarInsumos);
router.post('/insumos', requierePermiso('catalogo_insumos', 'crear'), c.crearInsumo);
router.put('/insumos/:id', requierePermiso('catalogo_insumos', 'editar'), c.editarInsumo);

module.exports = router;

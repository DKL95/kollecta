const express = require("express");

const {
    estadoPush,
    suscribir,
    desuscribir,
    actualizarPreferencias,
    enviarPrueba
} = require("../controllers/pushController");
const { requiereAuth } = require("../middleware/auth");
const { registrarOperacion } = require("../middleware/registrarOperacion");

const router = express.Router();

router.use(requiereAuth);

router.get("/", estadoPush);
router.post("/suscripciones", registrarOperacion("activar notificaciones push"), suscribir);
router.delete("/suscripciones", registrarOperacion("desactivar notificaciones push"), desuscribir);
router.put("/preferencias", registrarOperacion("preferencias de notificaciones"), actualizarPreferencias);
router.post("/prueba", enviarPrueba);

module.exports = router;

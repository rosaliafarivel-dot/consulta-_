#!/bin/bash
echo "Iniciando despliegue de integra-front..."
npm install
npm run build
echo "Build terminado. Recargando en PM2..."
pm2 reload integra-front
echo "Despliegue finalizado exitosamente."

CREATE TABLE correlativos_informe_vigencia (
  gestion INTEGER PRIMARY KEY,
  ultimo INTEGER NOT NULL CHECK (ultimo > 0)
);

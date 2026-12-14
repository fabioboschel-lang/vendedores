// Configuración pública de cada sitio. Solo se usa WELINK en el dominio de producción.
const produccion = {
  url: "https://qexgbswdbwlpydolpcll.supabase.co",
  clave: "sb_publishable_3Vo6VOuDzVbN5355c9HeDA_1YwQPR6l",
  ventas: "https://ventas.passflow.space/"
};

const desarrollo = {
  url: "http://127.0.0.1:54321",
  clave: "sb_publishable_reemplazar_por_clave_local",
  ventas: "http://127.0.0.1:4174/"
};

export const config = location.origin === "https://vendedores.passflow.space" ? produccion : desarrollo;

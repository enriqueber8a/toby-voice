/** Servicios sugeridos por giro para el onboarding (el dueño ajusta precios). */
export type PresetService = { name: string; duration_min: number; price_mxn: number; buffer_min: number; aliases: string[] };

export const PRESETS: Record<string, PresetService[]> = {
  barberia: [
    { name: "Corte de caballero", duration_min: 30, price_mxn: 200, buffer_min: 5, aliases: ["corte", "corte de pelo", "corte clásico"] },
    { name: "Fade / degradado", duration_min: 45, price_mxn: 250, buffer_min: 5, aliases: ["fade", "degradado", "desvanecido", "taper"] },
    { name: "Arreglo de barba", duration_min: 30, price_mxn: 150, buffer_min: 5, aliases: ["barba", "perfilado", "rasurado"] },
    { name: "Corte + barba", duration_min: 60, price_mxn: 320, buffer_min: 10, aliases: ["corte y barba", "combo"] },
    { name: "Corte infantil", duration_min: 30, price_mxn: 160, buffer_min: 5, aliases: ["niño", "corte de niño", "infantil"] },
  ],
  peluqueria: [
    { name: "Corte de dama", duration_min: 60, price_mxn: 350, buffer_min: 10, aliases: ["corte", "corte de pelo", "despuntar"] },
    { name: "Tinte", duration_min: 120, price_mxn: 900, buffer_min: 15, aliases: ["color", "canas", "teñir"] },
    { name: "Peinado", duration_min: 45, price_mxn: 400, buffer_min: 10, aliases: ["peinar", "ondas", "planchado"] },
    { name: "Mechas / balayage", duration_min: 180, price_mxn: 1800, buffer_min: 15, aliases: ["mechas", "luces", "balayage", "rayitos"] },
    { name: "Corte de caballero", duration_min: 30, price_mxn: 200, buffer_min: 5, aliases: ["corte hombre", "corte caballero"] },
  ],
  spa: [
    { name: "Masaje relajante", duration_min: 60, price_mxn: 700, buffer_min: 15, aliases: ["masaje", "relajante"] },
    { name: "Facial", duration_min: 60, price_mxn: 650, buffer_min: 15, aliases: ["limpieza facial", "facial"] },
    { name: "Manicure", duration_min: 45, price_mxn: 300, buffer_min: 10, aliases: ["uñas", "manos"] },
    { name: "Pedicure", duration_min: 60, price_mxn: 380, buffer_min: 10, aliases: ["pies", "pedi"] },
  ],
  consultorio: [
    { name: "Consulta general", duration_min: 30, price_mxn: 500, buffer_min: 10, aliases: ["consulta", "cita"] },
    { name: "Primera consulta", duration_min: 45, price_mxn: 700, buffer_min: 10, aliases: ["primera vez", "valoración"] },
  ],
  otro: [{ name: "Cita", duration_min: 30, price_mxn: 0, buffer_min: 0, aliases: ["cita", "servicio"] }],
};

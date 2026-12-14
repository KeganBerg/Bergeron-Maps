import type { CustomerWords } from './types';

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const es: CustomerWords = {
  hello: (first) => (first ? `Hola, ${first}:` : 'Hola:'),
  team: 'El equipo de Bergeron Maps',
  welcomeAboard: 'Le damos la bienvenida,',
  thanks: 'Gracias,',
  helpHeading: 'Estamos aquí para ayudarle',
  helpBody: (phone, email) => `Llámenos al ${phone}, escriba a ${email} o responda a este correo.`,
  helpNoReply: (phone, email) => `Llámenos al ${phone} o escriba a ${email}.`,
  days: (n) => `${n} ${s(n, 'día', 'días')}`,
  locations: (n) => `${n} ${s(n, 'ubicación', 'ubicaciones')}`,
  perMonth: (amount) => `${amount} al mes`,

  order: {
    heading: 'Su pedido',
    company: 'Empresa',
    locations: 'Ubicaciones',
    newLocations: 'Ubicaciones nuevas',
    contract: 'Contrato',
    contractValue: (m) => `${m} meses, con pago mensual`,
    monthlyFee: 'Cuota mensual',
    monthlyStarts: 'Empieza 30 días después de su pago',
  },
  signInLink: {
    once: 'Este botón inicia su sesión una sola vez, dentro de una hora. Después, inicie sesión con este correo y le enviaremos un enlace nuevo. No hay contraseña que recordar.',
    withEmail: (email) =>
      `Inicie sesión con este correo (${email}) y le enviaremos un enlace para entrar. No hay contraseña que recordar.`,
    onceShort: 'Este botón inicia su sesión una sola vez, dentro de una hora. Después, inicie sesión como siempre.',
    usual: 'Inicie sesión con el correo que usa para Bergeron Maps.',
  },

  welcome: {
    subject: 'Le damos la bienvenida a Bergeron Maps',
    preview: 'Su cuenta está abierta. Estos son sus primeros pasos.',
    heading: 'Le damos la bienvenida a Bergeron Maps',
    intro: (company) => `Gracias por elegir Bergeron Maps. La cuenta de ${company} está abierta y lista para usted.`,
    button: 'Iniciar sesión y empezar',
    stepsHeading: 'Sus primeros pasos',
    steps: (n) => [
      [
        `Ponga nombre a su empresa y a ${s(n, 'su ubicación', 'sus ubicaciones')}`,
        'Agregue el nombre y la dirección de cada sitio.',
      ],
      [
        'Cree su primer mapa',
        'Responda cuatro preguntas y nosotros colocamos las filas, o empiece con una foto de su dibujo a mano.',
      ],
      ['Publíquelo', 'Sus cambios quedan como borrador hasta que publique.'],
      ['Imprima letreros QR', 'Imprima uno para cada piso. Los visitantes lo escanean para abrir su mapa.'],
      ['Dé acceso a su equipo', 'Comparta el código del sitio o agregue gerentes por correo.'],
    ],
    checklist:
      'Una lista en su página de inicio le guía en cada paso. Hay videos cortos de capacitación en Capacitación, en la barra lateral.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1
        ? 'Su nueva ubicación de Bergeron Maps está lista'
        : `Sus ${n} nuevas ubicaciones de Bergeron Maps están listas`,
    preview: (n) => `Gracias por su pedido. Así se ${s(n, 'agrega', 'agregan')}.`,
    heading: (n) => (n === 1 ? 'Su nueva ubicación está lista' : `Sus ${n} nuevas ubicaciones están listas`),
    intro: (company, n) =>
      `Gracias por crecer con Bergeron Maps. ${company} ahora tiene espacio para ${n} ${s(n, 'ubicación más', 'ubicaciones más')}.`,
    button: (n) => s(n, 'Agregar su nueva ubicación', 'Agregar sus nuevas ubicaciones'),
    stepsHeading: (n) => s(n, 'Cómo agregarla', 'Cómo agregarlas'),
    steps: (n) => [
      ['Abra Sitios y personas', 'Está en la barra lateral.'],
      ['Haga clic en Agregar sitio', `Dele a ${s(n, 'la ubicación', 'cada una')} un nombre y una dirección.`],
      ['Cree el mapa y publíquelo', 'Luego imprima letreros QR para cada piso.'],
    ],
  },
  overdue: {
    subject: (days) => `Pago vencido: quedan ${days} antes de que se detenga su servicio de Bergeron Maps`,
    preview: (days) => `Pague en ${days} para que sus mapas sigan funcionando.`,
    heading: (days) => `Pago vencido: quedan ${days}`,
    couldNot: (amount, company) =>
      `No pudimos cobrar el pago mensual de ${amount} del servicio de Bergeron Maps de ${company}.`,
    willStop: (days) => `Si no se paga en ${days}, su servicio se detendrá.`,
    whatStops:
      'Su equipo no podrá abrir sus mapas y sus enlaces públicos no funcionarán hasta que se realice el pago. No se borra nada.',
    amountDue: 'Monto pendiente',
    payBy: 'Pague antes del',
    pay: 'Pagar ahora',
    note: 'En esa página puede pagar con otra tarjeta. ¿Ya pagó? Gracias, puede ignorar este correo.',
  },
  paused: {
    subject: 'Su servicio de Bergeron Maps está en pausa',
    preview: 'Sus mapas están apagados hasta que se realice el pago. No se ha borrado nada.',
    heading: 'Su servicio de Bergeron Maps está en pausa',
    body: 'No pudimos cobrar su pago, así que su servicio está en pausa: su equipo no puede abrir sus mapas y sus enlaces públicos no funcionan. No se ha borrado nada.',
    back: 'Todo vuelve en cuanto se realice el pago.',
    amountDue: 'Monto pendiente',
    pay: 'Pagar ahora',
    open: 'Abrir Bergeron Maps',
    mistake: '¿Cree que es un error? Responda a este correo.',
  },
  term: {
    tell: (email) => `Responda a este correo o escriba a ${email}.`,
    headsUp: {
      subject: (f) => `Su plazo de Bergeron Maps termina el ${f.ends}`,
      heading: (f) => `Su plazo termina en ${f.daysLeft} días`,
      lines: (f) => [
        `El plazo de ${f.months} meses de ${f.company} (${f.where}) termina el <strong>${f.ends}</strong>.`,
        `Se renueva automáticamente por otros ${f.months} meses al mismo precio, ${f.price}. No tiene que hacer nada.`,
        `Si no quiere que se renueve, avísenos antes del <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Último aviso: su plazo de Bergeron Maps se renueva el ${f.ends}`,
      heading: (f) => `Su plazo se renueva en ${f.daysLeft} días`,
      lines: (f) => [
        `El plazo de ${f.months} meses de ${f.company} (${f.where}) termina el <strong>${f.ends}</strong>. Luego empieza automáticamente un nuevo plazo de ${f.months} meses, a ${f.price}.`,
        `Si no quiere que se renueve, avísenos antes del <strong>${f.noticeBy}</strong>, dentro de ${f.daysToNotice} ${s(f.daysToNotice, 'día', 'días')}. ${f.tell}`,
        'Si quiere conservar sus mapas, no tiene que hacer nada.',
      ],
    },
    renewed: {
      subject: () => 'Su plazo de Bergeron Maps se renovó',
      heading: () => 'Su plazo se renovó',
      lines: (f) => [
        `Un nuevo plazo de ${f.months} meses para ${f.company} (${f.where}) empezó el ${f.begins}. Termina el <strong>${f.ends}</strong>.`,
        `El precio sigue siendo ${f.price}. Cada factura mensual muestra cuántos meses del plazo quedan.`,
        'Gracias por seguir con nosotros.',
      ],
    },
  },
  unfinished: {
    subject: 'Su pedido de Bergeron Maps no está terminado',
    preview: 'No se cobró nada. Sus opciones están guardadas.',
    heading: 'Su pedido no está terminado',
    started: (company) =>
      `Empezó un pedido${company ? ` para ${company}` : ''} en bergeronmaps.com pero no terminó de pagar, así que no se cobró nada.`,
    ifStill: 'Si todavía quiere su mapa, el botón de abajo abre el pedido con sus opciones ya puestas.',
    button: 'Terminar su pedido',
    onlyOnce: 'Este es el único recordatorio que enviaremos sobre este pedido.',
  },
  quote: {
    subject: 'Su cotización de Bergeron Maps',
    preview: 'Aquí está la cotización que pidió, con un enlace para hacer el pedido.',
    heading: 'Su cotización de Bergeron Maps',
    intro: 'Aquí está la cotización que pidió en bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Configuración, 1 ubicación' : `Configuración, ${n} ubicaciones a ${each} cada una`),
    oneTime: (total) => `${total} una sola vez`,
    monthly: 'Servicio mensual',
    monthlyValue: (perMonth) => `${perMonth}, desde 30 días después de pagar la configuración`,
    term: 'Plazo',
    termValue: (m) => `${m} meses`,
    assisted: 'Configuración asistida',
    assistedValue: 'Incluida: le ayudamos a crear sus primeros mapas',
    due: 'A pagar al hacer el pedido',
    button: 'Abrir este pedido',
    note: 'El botón abre el pedido con estas opciones, listo para pagar.',
  },
};

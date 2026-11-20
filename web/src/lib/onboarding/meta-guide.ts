// What Facebook asks for when an agent connects a dedicated number, screen by screen, and what to put
// in each field. Order and fields follow Kapso's "Bring your own SIM" steps and Meta's Embedded Signup
// screens (read 2026-11-19). Facebook's own Spanish wording was not checked, so labels are close
// descriptions, not quotes; the two warnings between «» are the ones the project already uses.

export interface GuideValues {
  /** The agent's name, for the business name and the display name. */
  name: string;
  email: string;
  /** Address of the agent's public page; undefined until the agent has one. */
  website: string | undefined;
}

export interface GuideField {
  label: string;
  /** What to put, as it would look typed in. */
  value: string;
  note?: string;
  /** Text the agent can copy with one tap, when it is theirs to paste. */
  copy?: string;
}

export interface GuideScreen {
  id: string;
  title: string;
  /** Facebook shows this one only in some cases. */
  onlyIf?: string;
  fields: readonly GuideField[];
  button: string;
  tip?: string;
}

const CONNECT: GuideScreen = {
  id: 'conectar',
  title: 'Conecta tu cuenta',
  fields: [],
  button: 'Continuar',
  tip: 'Entra con la cuenta de Facebook que administra tu negocio y revisa lo que podrá hacer tu asistente.',
};

const NUMBER: GuideScreen = {
  id: 'numero',
  title: 'Agrega tu número de WhatsApp',
  fields: [
    {
      label: 'Número de teléfono',
      value: 'Ingresar un número nuevo',
      note: 'Déjalo así. No elijas «usar un nombre visible con un número virtual».',
    },
    { label: 'País', value: 'México (+52)' },
    {
      label: 'Número',
      value: '10 dígitos de tu celular',
      note: 'El número que solo usará tu asistente, sin WhatsApp. Una línea nueva puede traer la cuenta de su dueño anterior: si la tiene, bórrala primero.',
    },
    {
      label: 'Cómo verificarlo',
      value: 'Mensaje de texto (SMS)',
      note: 'Si no te llega, puedes cambiar a llamada.',
    },
  ],
  button: 'Siguiente',
};

const CODE: GuideScreen = {
  id: 'codigo',
  title: 'Verifica tu número',
  fields: [
    {
      label: 'Código',
      value: '6 dígitos',
      note: 'Llega por SMS a ese celular. Si no llega, espera a que termine el contador y pide otro.',
    },
  ],
  button: 'Siguiente',
};

const ASSETS: GuideScreen = {
  id: 'activos',
  title: 'Elige lo que compartes',
  fields: [
    {
      label: 'Portafolio de negocio',
      value: 'El de tu negocio',
      note: 'Si no tienes uno, Facebook te deja crearlo en la siguiente pantalla.',
    },
    {
      label: 'Cuenta de WhatsApp Business',
      value: 'Crear una cuenta de WhatsApp Business',
      note: 'Déjala así. Si ya tienes una, puedes elegirla.',
    },
  ],
  button: 'Siguiente',
};

const PERMISSIONS: GuideScreen = {
  id: 'permisos',
  title: 'Revisa lo que compartes',
  fields: [],
  button: 'Confirmar',
  tip: 'Deja marcados todos los permisos que pide Facebook. Verás «Conectando tu cuenta» unos segundos.',
};

const DONE: GuideScreen = {
  id: 'listo',
  title: 'Tu cuenta está conectada',
  fields: [],
  button: 'Finalizar',
  tip: 'Pulsa Finalizar: así Facebook te regresa aquí para terminar.',
};

function companyScreen({ name, email, website }: GuideValues): GuideScreen {
  return {
    id: 'empresa',
    title: 'Crea tu empresa',
    onlyIf: 'Solo si Facebook te pide crear el portafolio',
    fields: [
      { label: 'Nombre de la empresa', value: name, copy: name },
      { label: 'Correo', value: email, copy: email },
      { label: 'Categoría', value: 'La más parecida a seguros' },
      { label: 'País', value: 'México' },
      {
        label: 'Sitio web',
        value: website ?? 'El enlace de tu página (está en Ajustes)',
        ...(website === undefined ? {} : { copy: website }),
        note: 'Pega tu enlace. No marques «mi negocio no tiene sitio web»: sin sitio, la cuenta no puede enviar mensajes.',
      },
      { label: 'Zona horaria', value: 'La de tu ciudad' },
    ],
    button: 'Siguiente',
  };
}

function displayNameScreen(name: string): GuideScreen {
  return {
    id: 'nombre',
    title: 'Nombre que verán tus clientes',
    onlyIf: 'Solo si Facebook te lo pide',
    fields: [
      {
        label: 'Nombre para mostrar',
        value: name,
        copy: name,
        note: 'Es lo que ven tus clientes en lugar de tu número. Facebook lo revisa después.',
      },
    ],
    button: 'Siguiente',
  };
}

export function guideScreens(values: GuideValues): GuideScreen[] {
  return [
    CONNECT,
    NUMBER,
    CODE,
    ASSETS,
    companyScreen(values),
    displayNameScreen(values.name),
    PERMISSIONS,
    DONE,
  ];
}

/** The agent's own data for the guide: what they will copy into Facebook's fields. */
export function guideValues(
  agent: { name: string; email: string; public_email: string | null; slug: string | null },
  siteUrl: string,
): GuideValues {
  return {
    name: agent.name,
    email: agent.public_email ?? agent.email,
    website: agent.slug === null ? undefined : `${siteUrl}/agente/${agent.slug}`,
  };
}

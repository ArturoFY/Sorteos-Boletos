/**
 * Participant Helper Utilities
 * Provides robust normalization, alias resolution, and column mapping.
 */

// Common synonyms for participant fields
export const NAME_ALIASES = [
  'nombre',
  'nombres',
  'nombre completo',
  'nombres y apellidos',
  'nombre y apellido',
  'apellidos y nombres',
  'apellido y nombre',
  'participante',
  'participantes',
  'cliente',
  'clientes',
  'colaborador',
  'empleado',
  'usuario',
  'alumno',
  'socio',
  'name',
  'full name',
  'fullname',
  'player'
];

export const DOCUMENT_ALIASES = [
  'dni',
  'documento',
  'doc',
  'cedula',
  'cédula',
  'rut',
  'ci',
  'identificacion',
  'identificación',
  'id',
  'nro documento',
  'num doc'
];

export const CONTACT_ALIASES = [
  'telefono',
  'teléfono',
  'celular',
  'movil',
  'móvil',
  'whatsapp',
  'phone',
  'mobile'
];

export const EMAIL_ALIASES = [
  'email',
  'correo',
  'correo electronico',
  'correo electrónico',
  'e-mail',
  'mail'
];

/**
 * Normalizes a header string for comparison (lowercase, trimmed, without accents)
 */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Intelligently retrieves the full display name of any participant object,
 * regardless of the specific column header used (Nombre, Nombres y Apellidos, Participante, etc.)
 */
export function getParticipantName(participant: Record<string, any> | null | undefined): string {
  if (!participant || typeof participant !== 'object') return 'Participante';

  // 1. Direct check on exact standard keys
  if (participant.Nombre && String(participant.Nombre).trim() !== '') return String(participant.Nombre).trim();
  if (participant.nombre && String(participant.nombre).trim() !== '') return String(participant.nombre).trim();
  if (participant.NOMBRE && String(participant.NOMBRE).trim() !== '') return String(participant.NOMBRE).trim();

  // 2. Check compound / full name keys
  const compoundKeys = [
    'Nombres y Apellidos', 'Nombres y apellidos', 'nombres y apellidos', 'NOMBRES Y APELLIDOS',
    'Nombre Completo', 'Nombre completo', 'nombre completo', 'NOMBRE COMPLETO',
    'Nombre y Apellido', 'Nombre y apellido', 'nombre y apellido',
    'Apellidos y Nombres', 'Apellidos y nombres',
    'Participante', 'participante', 'PARTICIPANTE',
    'Nombres', 'nombres', 'NOMBRES',
    'Cliente', 'cliente', 'CLIENTE',
    'Name', 'name', 'NAME',
    'Full Name', 'full name', 'FULL NAME'
  ];

  for (const key of compoundKeys) {
    if (participant[key] && String(participant[key]).trim() !== '') {
      return String(participant[key]).trim();
    }
  }

  // 3. Separate Nombre and Apellido fields if present
  const keys = Object.keys(participant).filter(k => !k.startsWith('_'));
  const firstNameKey = keys.find(k => {
    const norm = normalizeHeader(k);
    return norm === 'nombre' || norm === 'nombres' || norm === 'firstname';
  });
  const lastNameKey = keys.find(k => {
    const norm = normalizeHeader(k);
    return norm === 'apellido' || norm === 'apellidos' || norm === 'lastname';
  });

  if (firstNameKey && lastNameKey) {
    const first = String(participant[firstNameKey] || '').trim();
    const last = String(participant[lastNameKey] || '').trim();
    const combined = `${first} ${last}`.trim();
    if (combined) return combined;
  }

  // 4. Check any key that contains 'nombr', 'name', 'participante', or 'cliente'
  const fuzzyNameKey = keys.find(k => {
    const norm = normalizeHeader(k);
    return (
      norm.includes('nombr') ||
      norm.includes('name') ||
      norm.includes('participante') ||
      norm.includes('cliente')
    );
  });

  if (fuzzyNameKey && participant[fuzzyNameKey] && String(participant[fuzzyNameKey]).trim() !== '') {
    return String(participant[fuzzyNameKey]).trim();
  }

  // 5. Fallback: First non-internal, non-empty text value in the object
  for (const k of keys) {
    const val = participant[k];
    if (typeof val === 'string' && val.trim() !== '' && !val.includes('T') && val.length > 1) {
      return val.trim();
    }
  }

  return 'Participante';
}

/**
 * Tries to find a suggested existing column to map a new column into.
 */
export function suggestColumnMatch(newCol: string, existingCols: string[]): string | null {
  const normNew = normalizeHeader(newCol);

  // Exact match
  const exact = existingCols.find(e => normalizeHeader(e) === normNew);
  if (exact) return exact;

  // Name match
  const isNewName = NAME_ALIASES.some(alias => normalizeHeader(alias) === normNew || normNew.includes(normalizeHeader(alias)));
  if (isNewName) {
    const existingName = existingCols.find(e => {
      const normE = normalizeHeader(e);
      return NAME_ALIASES.some(alias => normalizeHeader(alias) === normE || normE.includes(normalizeHeader(alias)));
    });
    if (existingName) return existingName;
  }

  // Document match
  const isNewDoc = DOCUMENT_ALIASES.some(alias => normalizeHeader(alias) === normNew);
  if (isNewDoc) {
    const existingDoc = existingCols.find(e => {
      const normE = normalizeHeader(e);
      return DOCUMENT_ALIASES.some(alias => normalizeHeader(alias) === normE);
    });
    if (existingDoc) return existingDoc;
  }

  // Email match
  const isNewEmail = EMAIL_ALIASES.some(alias => normalizeHeader(alias) === normNew);
  if (isNewEmail) {
    const existingEmail = existingCols.find(e => {
      const normE = normalizeHeader(e);
      return EMAIL_ALIASES.some(alias => normalizeHeader(alias) === normE);
    });
    if (existingEmail) return existingEmail;
  }

  // Phone match
  const isNewPhone = CONTACT_ALIASES.some(alias => normalizeHeader(alias) === normNew);
  if (isNewPhone) {
    const existingPhone = existingCols.find(e => {
      const normE = normalizeHeader(e);
      return CONTACT_ALIASES.some(alias => normalizeHeader(alias) === normE);
    });
    if (existingPhone) return existingPhone;
  }

  return null;
}

/**
 * Normalizes an array of records by mapping their keys according to a column map
 */
export function applyColumnMapping(
  records: Record<string, any>[],
  columnMap: Record<string, string> // e.g. { "Nombres y Apellidos": "Nombre", "DNI": "DNI" }
): Record<string, any>[] {
  return records.map(record => {
    const mapped: Record<string, any> = {};
    Object.entries(record).forEach(([key, val]) => {
      const targetCol = columnMap[key] || key;
      // If target column is already filled, combine or keep the most descriptive
      if (mapped[targetCol] && String(mapped[targetCol]).trim() !== '') {
        if (String(val).trim() !== '' && String(val) !== String(mapped[targetCol])) {
          mapped[`${targetCol}_extra`] = val;
        }
      } else {
        mapped[targetCol] = val;
      }
    });
    return mapped;
  });
}

export const PASSWORD_POLICY_MSG =
  'La contraseña debe tener mínimo 8 caracteres, al menos una letra mayúscula, un número y un carácter especial.';

export function validarPasswordSegura(password: string): string | null {
  const pwd = String(password || '');
  if (pwd.length < 8) {
    return 'La contraseña debe tener mínimo 8 caracteres.';
  }
  if (!/[A-Z]/.test(pwd)) {
    return 'La contraseña debe contener al menos una letra mayúscula.';
  }
  if (!/[0-9]/.test(pwd)) {
    return 'La contraseña debe contener al menos un número.';
  }
  if (!/[^A-Za-z0-9]/.test(pwd)) {
    return 'La contraseña debe contener al menos un carácter especial (ej. @, #, $, %, *, !).';
  }
  return null;
}

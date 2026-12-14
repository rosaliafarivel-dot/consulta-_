export const PASSWORD_POLICY_HINT =
  'Mínimo 8 caracteres, al menos 1 letra mayúscula, 1 número y 1 carácter especial (ej. @, #, $, *, !).';

export function validarPasswordSegura(password: string): string | null {
  const pwd = String(password || '');
  if (pwd.length < 8) return 'La contraseña debe tener mínimo 8 caracteres.';
  if (!/[A-Z]/.test(pwd)) return 'La contraseña debe incluir al menos una letra mayúscula.';
  if (!/[0-9]/.test(pwd)) return 'La contraseña debe incluir al menos un número.';
  if (!/[^A-Za-z0-9]/.test(pwd)) return 'La contraseña debe incluir al menos un carácter especial (ej. @, #, $, *, !).';
  return null;
}

export function generarPasswordSegura(): string {
  const mayus = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const minus = 'abcdefghjkmnpqrstuvwxyz';
  const nums = '23456789';
  const esp = '!@#$%*?';
  const all = mayus + minus + nums + esp;
  const arr = [
    mayus[Math.floor(Math.random() * mayus.length)],
    minus[Math.floor(Math.random() * minus.length)],
    nums[Math.floor(Math.random() * nums.length)],
    esp[Math.floor(Math.random() * esp.length)],
  ];
  while (arr.length < 10) {
    arr.push(all[Math.floor(Math.random() * all.length)]);
  }
  return arr.sort(() => Math.random() - 0.5).join('');
}

// src/lib/otp.test.ts
import { describe, it, expect } from 'vitest';
import { extractCode } from './otp';

describe('extractCode', () => {
  it('detecta código en español con palabra clave', () => {
    expect(extractCode('', 'Tu código de verificación es 492817')).toBe('492817');
  });

  it('detecta código en inglés', () => {
    expect(extractCode('', 'Your verification code is 738291')).toBe('738291');
  });

  it('detecta código de 7 dígitos con dos puntos', () => {
    expect(extractCode('', 'Microsoft account security code: 1234567')).toBe('1234567');
  });

  it('detecta código presente en el asunto', () => {
    expect(extractCode('123456 is your code', 'Hola')).toBe('123456');
  });

  it('ignora un año cuando no hay palabra clave', () => {
    expect(extractCode('Newsletter', 'Lo mejor del 2024 para ti')).toBeNull();
  });

  it('no confunde un teléfono largo con un código', () => {
    expect(extractCode('', 'Llámanos al 18005551234 para más info')).toBeNull();
  });

  it('devuelve null si no hay candidatos', () => {
    expect(extractCode('Hola', 'Sin números aquí')).toBeNull();
  });

  it('prefiere el token de 6 dígitos junto a la palabra clave', () => {
    expect(extractCode('', 'Pedido 12 confirmado. Tu code es 884412 gracias')).toBe('884412');
  });

  it('detecta un código alfanumérico junto a palabra clave', () => {
    expect(extractCode('', 'Tu code de acceso es AB1234')).toBe('AB1234');
  });

  it('prefiere el código de 6 dígitos sobre un año cercano a la palabra clave', () => {
    expect(extractCode('', 'En 2024 tu código de verificación es 553311')).toBe('553311');
  });

  it('no cuenta una palabra clave incrustada en otra palabra', () => {
    // "code" aparece dentro de "encoded"; sin keyword real, un número de 4 dígitos sin contexto -> null
    expect(extractCode('', 'El archivo fue encoded como 4521')).toBeNull();
  });
});

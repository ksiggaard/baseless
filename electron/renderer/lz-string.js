// LZString base64 compression (compatible with pieroxy/lz-string 1.4.5).
// Adapted from lz-string by Pieroxy, WTFPL v2 — see README/credits.
const f = String.fromCharCode;
const keyStrBase64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
const baseReverseDic = Object.create(null);

function getBaseValue(alphabet, character) {
  if (!baseReverseDic[alphabet]) {
    const map = Object.create(null);
    for (let i = 0; i < alphabet.length; i++) map[alphabet.charAt(i)] = i;
    baseReverseDic[alphabet] = map;
  }
  return baseReverseDic[alphabet][character];
}

function compress(input, bitsPerChar, getCharFromInt) {
  if (input == null) return "";
  let i, value;
  const dictionary = Object.create(null);
  const dictionaryToCreate = Object.create(null);
  let c = "", wc = "", w = "";
  let enlargeIn = 2, dictSize = 3, numBits = 2;
  const data = [];
  let dataVal = 0, dataPos = 0;

  for (let ii = 0; ii < input.length; ii += 1) {
    c = input.charAt(ii);
    if (!Object.prototype.hasOwnProperty.call(dictionary, c)) {
      dictionary[c] = dictSize++;
      dictionaryToCreate[c] = true;
    }
    wc = w + c;
    if (Object.prototype.hasOwnProperty.call(dictionary, wc)) {
      w = wc;
    } else {
      if (Object.prototype.hasOwnProperty.call(dictionaryToCreate, w)) {
        if (w.charCodeAt(0) < 256) {
          for (i = 0; i < numBits; i++) {
            dataVal <<= 1;
            if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
          }
          value = w.charCodeAt(0);
          for (i = 0; i < 8; i++) {
            dataVal = (dataVal << 1) | (value & 1);
            if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
            value >>= 1;
          }
        } else {
          value = 1;
          for (i = 0; i < numBits; i++) {
            dataVal = (dataVal << 1) | value;
            if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
            value = 0;
          }
          value = w.charCodeAt(0);
          for (i = 0; i < 16; i++) {
            dataVal = (dataVal << 1) | (value & 1);
            if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
            value >>= 1;
          }
        }
        enlargeIn--;
        if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
        delete dictionaryToCreate[w];
      } else {
        value = dictionary[w];
        for (i = 0; i < numBits; i++) {
          dataVal = (dataVal << 1) | (value & 1);
          if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
          value >>= 1;
        }
      }
      enlargeIn--;
      if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
      dictionary[wc] = dictSize++;
      w = String(c);
    }
  }

  if (w !== "") {
    if (Object.prototype.hasOwnProperty.call(dictionaryToCreate, w)) {
      if (w.charCodeAt(0) < 256) {
        for (i = 0; i < numBits; i++) {
          dataVal <<= 1;
          if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
        }
        value = w.charCodeAt(0);
        for (i = 0; i < 8; i++) {
          dataVal = (dataVal << 1) | (value & 1);
          if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
          value >>= 1;
        }
      } else {
        value = 1;
        for (i = 0; i < numBits; i++) {
          dataVal = (dataVal << 1) | value;
          if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
          value = 0;
        }
        value = w.charCodeAt(0);
        for (i = 0; i < 16; i++) {
          dataVal = (dataVal << 1) | (value & 1);
          if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
          value >>= 1;
        }
      }
      enlargeIn--;
      if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
      delete dictionaryToCreate[w];
    } else {
      value = dictionary[w];
      for (i = 0; i < numBits; i++) {
        dataVal = (dataVal << 1) | (value & 1);
        if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
        value >>= 1;
      }
    }
    enlargeIn--;
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
  }

  value = 2;
  for (i = 0; i < numBits; i++) {
    dataVal = (dataVal << 1) | (value & 1);
    if (dataPos === bitsPerChar - 1) { dataPos = 0; data.push(getCharFromInt(dataVal)); dataVal = 0; } else dataPos++;
    value >>= 1;
  }
  while (true) {
    dataVal <<= 1;
    if (dataPos === bitsPerChar - 1) { data.push(getCharFromInt(dataVal)); break; } else dataPos++;
  }
  return data.join("");
}

function decompress(length, resetValue, getNextValue) {
  const dictionary = [];
  let enlargeIn = 4, dictSize = 4, numBits = 3;
  let entry = "", w, c;
  const result = [];
  const data = { val: getNextValue(0), position: resetValue, index: 1 };
  for (let i = 0; i < 3; i++) dictionary[i] = i;

  const readBits = (max) => {
    let bits = 0, power = 1;
    while (power !== max) {
      const resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) {
        data.position = resetValue;
        data.val = getNextValue(data.index++);
      }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }
    return bits;
  };

  let next = readBits(Math.pow(2, 2));
  switch (next) {
    case 0: c = f(readBits(Math.pow(2, 8))); break;
    case 1: c = f(readBits(Math.pow(2, 16))); break;
    case 2: return "";
    default: return null;
  }
  dictionary[3] = c;
  w = c;
  result.push(c);
  while (true) {
    if (data.index > length) return "";
    c = readBits(Math.pow(2, numBits));
    switch (c) {
      case 0:
        dictionary[dictSize++] = f(readBits(Math.pow(2, 8)));
        c = dictSize - 1;
        enlargeIn--;
        break;
      case 1:
        dictionary[dictSize++] = f(readBits(Math.pow(2, 16)));
        c = dictSize - 1;
        enlargeIn--;
        break;
      case 2:
        return result.join("");
    }
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
    if (dictionary[c]) entry = dictionary[c];
    else if (c === dictSize) entry = w + w.charAt(0);
    else return null;
    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;
    w = entry;
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
  }
}

export function compressToBase64(input) {
  if (input == null) return "";
  let res = compress(String(input), 6, (a) => keyStrBase64.charAt(a));
  switch (res.length % 4) {
    case 1: return res + "===";
    case 2: return res + "==";
    case 3: return res + "=";
    default: return res;
  }
}

export function decompressFromBase64(input) {
  if (input == null) return "";
  if (input === "") return null;
  return decompress(input.length, 32, (index) => getBaseValue(keyStrBase64, input.charAt(index)));
}

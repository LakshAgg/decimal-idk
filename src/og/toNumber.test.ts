import { Decimal } from "../Decimal";
import { T } from "./base.test";

T('toNumber', function () {
  Decimal.setPrecision(40);
  Decimal.setNotation(false);

  // Positive zero
  var t = function (n: any, _x?: any) {
    T.assert(1 / new Decimal(n).toNumber() === Infinity);
  }

  t('0');
  t('0.0');
  t('0.000000000000');
  t('0e+0');
  t('0e-0');

  t = function (n: any, expected: any) {
    T.assertEqual(expected, new Decimal(n).toNumber());
  }
  t(1, 1);
  t('1', 1);
  t('1.0', 1);
  t('1e+0', 1);
  t('1e-0', 1);

  t(-1, -1);
  t('-1', -1);
  t('-1.0', -1);
  t('-1e+0', -1);
  t('-1e-0', -1);

  t('123.456789876543', 123.456789876543);
  t('-123.456789876543', -123.456789876543);

  t('1.1102230246251565e-16', 1.1102230246251565e-16);
  t('-1.1102230246251565e-16', -1.1102230246251565e-16);

  t('9007199254740991', 9007199254740991);
  t('-9007199254740991', -9007199254740991);

  t('1.7976931348623157e+308', 1.7976931348623157e+308);
});
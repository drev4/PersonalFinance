/** Invented movements with the structure of the files of each broker. */
export const TRANSACTIONS_CSV = `Fecha,Hora,Producto,ISIN,Bolsa de referencia,Centro de ejecución,Número,Precio,,Valor local,,Valor EUR,Tipo de cambio,Comisión AutoFX,Costes de transacción y/o externos EUR,Total EUR,ID Orden
10-06-2025,07:36,NEWCO AB,SE0000000014,OMX,,2,"0,0000",SEK,"0,00",SEK,"0,00","11,0000","0,00",,"0,00",
10-06-2025,07:36,NEWCO AB - NON TRADABLE,SE0000000014,DEG,,-2,"0,0000",SEK,"0,00",SEK,"0,00","11,0000","0,00",,"0,00",
05-06-2025,00:00,NEWCO AB - NON TRADABLE,SE0000000014,DEG,,2,"0,0000",SEK,"0,00",SEK,"0,00","11,0000","0,00",,"0,00",
03-03-2025,16:00,"ACME, INC.",US0000000019,NDQ,XNAS,-4,"150,0000",USD,"600,00",USD,"500,00","1,2000","-1,25","-2,00","496,75",order-3
15-01-2024,09:00,WORLD UCITS ETF,IE0000000017,XET,XETA,1,"1.050,0000",EUR,"-1050,00",EUR,"-1050,00","0,0000","0,00",,"-1050,00",order-2
15-01-2024,09:00,WORLD UCITS ETF,IE0000000017,XET,XETA,1,"1.050,0000",EUR,"-1050,00",EUR,"-1050,00","0,0000","0,00",,"-1050,00",order-2
10-01-2024,15:30,"ACME, INC.",US0000000019,NDQ,XNAS,10,"110,0000",USD,"-1100,00",USD,"-1000,00","1,1000","-2,50","-2,00","-1004,50",order-1
`;

export const ACCOUNT_CSV = `Fecha,Hora,Fecha valor,Producto,ISIN,Descripción,Tipo,Variación,,Saldo,,ID Orden
20-06-2025,07:00,19-06-2025,"ACME, INC.",US0000000019,Dividendo,,USD,"3,00",USD,"3,00",
15-05-2025,08:37,15-05-2025,,,"Transferir a su Cuenta de Efectivo en flatexDEGIRO Bank: 7,73 EUR",,,,EUR,"902,23",
15-05-2025,08:37,15-05-2025,,,Degiro Cash Sweep Transfer,,EUR,"-7,73",EUR,"894,50",
15-05-2025,06:44,14-05-2025,,,Ingreso Cambio de Divisa,,EUR,"7,73",EUR,"902,23",
15-05-2025,06:44,14-05-2025,,,Retirada Cambio de Divisa,"1,1000",USD,"-8,50",USD,"0,00",
14-05-2025,07:37,13-05-2025,"ACME, INC.",US0000000019,Retención del dividendo,,USD,"-1,50",USD,"8,50",
14-05-2025,07:37,13-05-2025,"ACME, INC.",US0000000019,Dividendo,,USD,"10,00",USD,"10,00",
03-03-2025,16:00,03-03-2025,"ACME, INC.",US0000000019,Retirada Cambio de Divisa,"1,2000",USD,"-600,00",USD,"0,00",order-3
03-03-2025,16:00,03-03-2025,"ACME, INC.",US0000000019,"Venta 4 Acme, Inc.@150 USD (US0000000019)",,USD,"600,00",USD,"600,00",order-3
01-02-2025,10:00,31-01-2025,,,Comisión de conectividad con el mercado 2025 (Nasdaq - NDQ),,EUR,"-2,50",EUR,"894,50",
11-01-2024,04:51,10-01-2024,,,Flatex Instant Deposit,,EUR,"4.000,00",EUR,"4000,00",
11-01-2024,04:51,10-01-2024,,,Reservation iDEAL,,EUR,"-4.000,00",EUR,"0,00",
09-01-2024,16:35,09-01-2024,,,Reservation iDEAL,,EUR,"4.000,00",EUR,"4000,00",
`;

export const ORDERS_CSV = [
  'Fecha de la orden;ISIN;Importe estimado;Nº de participaciones;Estado',
  '01/12/2026;IE0000000025;500 EUR;39,5;Finalizada',
  '01/12/2026;IE0000000025;500 EUR;;Cancelada',
  '04/11/2026;IE0000000025;1.000,50 EUR;80;Finalizada',
  '',
].join('\r\n');

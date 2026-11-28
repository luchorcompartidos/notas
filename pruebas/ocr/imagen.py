# Imagen de prueba: un ticket en español (con acentos y signos) algo girado y borroso, en webp como las de ANote.
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
f = ImageFont.truetype(F, 26); fb = ImageFont.truetype(F, 34)
im = Image.new('RGB', (1280, 860), (245, 240, 228)); d = ImageDraw.Draw(im)
lines = [("SUPERMERCADO LA ESQUINA", fb), ("Av. Rivadavia 1234 - CABA", f), ("Fecha: 28/11/2026  Hora: 16:45", f), ("", f),
         ("Leche entera 1 L ........ $ 1.250,00", f), ("Pan francés 500 g ....... $ 980,50", f), ("Café molido 250 g ....... $ 4.320,00", f),
         ("Total a pagar: $ 6.550,50", fb), ("", f), ("¡Gracias por su compra! Volvé pronto.", f), ("Thank you for shopping with us.", f)]
y = 40
for t, ft in lines:
    d.text((60, y), t, fill=(20, 20, 20), font=ft); y += 62 if ft == fb else 52
im.rotate(1.5, fillcolor=(245, 240, 228)).filter(ImageFilter.GaussianBlur(0.6)).save(sys.argv[1], 'WEBP', quality=80)

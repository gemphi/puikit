#!/usr/bin/env python3
"""Put the icons Phiogy's help names (public/data/help.json, `cdn:phiogy/icon/<name>.svg`) into the media store.

The icons are the house's (phikit appkit/asset/icon, drawn by its script/icon.py from asset/icon*.tsv); the web
reads them from the media store like every picture, so each is copied there under the key the help gives it. They
are media, never committed here.
    python help.py
"""
import json
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '..', '..')
HOUSE = os.path.join(KIT, '..', 'phikit', 'crates', 'appkit', 'asset', 'icon')
MEDIA = os.path.join(KIT, 'media', 'phi-media')

help = json.load(open(os.path.join(HERE, 'public', 'data', 'help.json'), encoding='utf-8'))
keys = sorted(set(re.findall(r'cdn:(phiogy/icon/[\w-]+\.svg)', json.dumps(help))))
for key in keys:
    os.makedirs(os.path.dirname(os.path.join(MEDIA, key)), exist_ok=True)
    shutil.copyfile(os.path.join(HOUSE, os.path.basename(key)), os.path.join(MEDIA, key))
print('copied', len(keys), 'icons:', ' '.join(os.path.basename(k)[:-4] for k in keys))

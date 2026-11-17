"""Add the premium-coverage warning to all ten locales.

Run once: python scripts/add-coverage-cost-keys.py

Written as a script because ten files have to gain the same three keys, and
doing that by hand is how one of them ends up with two — which shows up as a
customer in Türkiye seeing an untranslated key on the one screen whose whole
job is to be understood before they spend money.
"""

import io
import json
import os

STRINGS = {
    'en': {
        'costsMoreTitle': 'Data costs more here',
        'costsMoreBody':
            'Internet is more expensive at {{network}}, so your balance is '
            'used about {{times}}× faster here than at most networks.',
        'costsMoreLeft': 'About {{amount}} left at this network',
    },
    'ar': {
        'costsMoreTitle': 'البيانات أغلى هنا',
        'costsMoreBody':
            'الإنترنت أغلى في {{network}}، '
            'لذا يُستهلك رصيدك هنا أسرع بنحو {{times}}× '
            'من معظم الشبكات.',
        'costsMoreLeft': 'يتبقى نحو {{amount}} في هذه الشبكة',
    },
    'de': {
        'costsMoreTitle': 'Daten kosten hier mehr',
        'costsMoreBody':
            'Internet ist bei {{network}} teurer, daher wird Ihr Guthaben '
            'hier etwa {{times}}× schneller verbraucht als in den meisten '
            'Netzen.',
        'costsMoreLeft': 'Noch etwa {{amount}} in diesem Netz',
    },
    'es': {
        'costsMoreTitle': 'Los datos cuestan más aquí',
        'costsMoreBody':
            'Internet es más caro en {{network}}, así que tu saldo se '
            'consume aquí unas {{times}}× más rápido que en la mayoría de '
            'las redes.',
        'costsMoreLeft': 'Quedan unos {{amount}} en esta red',
    },
    'fr': {
        'costsMoreTitle': 'Les données coûtent plus cher ici',
        'costsMoreBody':
            "Internet est plus cher chez {{network}}, votre solde est donc "
            "consommé ici environ {{times}}× plus vite que sur la plupart "
            "des réseaux.",
        'costsMoreLeft': 'Il reste environ {{amount}} sur ce réseau',
    },
    'it': {
        'costsMoreTitle': 'Qui i dati costano di più',
        'costsMoreBody':
            'Internet costa di più presso {{network}}, quindi il tuo credito '
            'si consuma qui circa {{times}}× più velocemente che sulla '
            'maggior parte delle reti.',
        'costsMoreLeft': 'Restano circa {{amount}} su questa rete',
    },
    'nl': {
        'costsMoreTitle': 'Data kost hier meer',
        'costsMoreBody':
            'Internet is duurder bij {{network}}, dus je tegoed wordt hier '
            'ongeveer {{times}}× sneller verbruikt dan bij de meeste '
            'netwerken.',
        'costsMoreLeft': 'Nog ongeveer {{amount}} op dit netwerk',
    },
    'ru': {
        'costsMoreTitle': 'Здесь данные стоят дороже',
        'costsMoreBody':
            'Интернет у {{network}} дороже, поэтому ваш баланс расходуется '
            'здесь примерно в {{times}}× быстрее, чем в большинстве сетей.',
        'costsMoreLeft': 'В этой сети осталось около {{amount}}',
    },
    'sv': {
        'costsMoreTitle': 'Data kostar mer här',
        'costsMoreBody':
            'Internet är dyrare hos {{network}}, så ditt saldo förbrukas här '
            'ungefär {{times}}× snabbare än i de flesta nätverk.',
        'costsMoreLeft': 'Cirka {{amount}} kvar i detta nätverk',
    },
    'tr': {
        'costsMoreTitle': 'Burada veri daha pahalı',
        'costsMoreBody':
            '{{network}} konumunda internet daha pahalı, bu yüzden bakiyeniz '
            'burada çoğu ağa göre yaklaşık {{times}}× daha hızlı tükenir.',
        'costsMoreLeft': 'Bu ağda yaklaşık {{amount}} kaldı',
    },
}

LOCALES = 'src/shared/i18n/locales'


def main() -> None:
    for lang, keys in STRINGS.items():
        path = os.path.join(LOCALES, '%s.json' % lang)
        with io.open(path, encoding='utf-8') as f:
            data = json.load(f)

        connect = data.setdefault('connect', {})
        added = 0
        for key, value in keys.items():
            if key not in connect:
                connect[key] = value
                added += 1

        with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write('\n')

        print('%s: %d added' % (lang, added))


if __name__ == '__main__':
    main()

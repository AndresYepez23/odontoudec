"""Comprueba el catálogo público y los enlaces locales antes de publicarlo."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree
import json

ROOT = Path(__file__).resolve().parent.parent
DOMAIN = 'https://odontoudec.online'


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()
        self.h1_count = 0
        self.robots = []
        self.canonicals = []
        self.title = ''
        self.description = ''
        self.tool_forms = 0
        self._in_title = False

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'title':
            self._in_title = True
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        if tag == 'h1':
            self.h1_count += 1
        if tag == 'meta' and attrs.get('name', '').lower() == 'robots':
            self.robots.append(attrs.get('content', ''))
        if tag == 'meta' and attrs.get('name', '').lower() == 'description':
            self.description = attrs.get('content', '')
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonicals.append(attrs.get('href'))
        if tag == 'form' and attrs.get('data-tool'):
            self.tool_forms += 1
        for key in {'a': ('href',), 'img': ('src',), 'script': ('src',),
                    'link': ('href',), 'form': ('action',), 'use': ('href',)}.get(tag, ()):
            value = attrs.get(key)
            if value and not (tag == 'link' and attrs.get('rel') == 'canonical'):
                self.links.append(value)

    def handle_data(self, data):
        if self._in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == 'title':
            self._in_title = False


def file_for(route):
    path = unquote(urlsplit(route).path).lstrip('/')
    target = ROOT / path
    if target.is_dir():
        target = target / 'index.html'
    return target


def parsed(target, cache):
    if target not in cache:
        page = Page()
        page.feed(target.read_text(encoding='utf-8'))
        cache[target] = page
    return cache[target]


def main():
    catalog = json.loads((ROOT / 'assets/public-search-index.json').read_text())
    sitemap = ElementTree.parse(ROOT / 'sitemap.xml')
    namespace = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}
    locations = [node.text for node in sitemap.findall('.//s:loc', namespace)]
    expected = [urljoin(DOMAIN, record['path']) for record in catalog]
    problems = []
    if locations != expected:
        problems.append('El sitemap y el índice de búsqueda público no coinciden.')
    if len(expected) != len(set(expected)):
        problems.append('Hay rutas públicas repetidas.')
    cache = {}
    svg_ids = {}
    destinations = set()
    titles = {}
    descriptions = {}
    for address in expected:
        source = file_for(address)
        if not source.is_file():
            problems.append(f'Falta página del catálogo: {address}')
            continue
        html = parsed(source, cache)
        if html.canonicals != [address]:
            problems.append(f'Canónica incorrecta: {address}')
        if html.h1_count != 1 or any('noindex' in rule.lower() for rule in html.robots):
            problems.append(f'Encabezado o indexación incorrecta: {address}')
        for label, value, seen in (('título', html.title.strip(), titles),
                                   ('descripción', html.description.strip(), descriptions)):
            if not value:
                problems.append(f'Falta {label}: {address}')
            elif value in seen:
                problems.append(f'{label.capitalize()} repetido: {seen[value]} y {address}')
            else:
                seen[value] = address
        if '/herramientas/' in urlsplit(address).path and html.tool_forms != 1:
            problems.append(f'Herramienta sin formulario funcional: {address}')
        for raw in html.links:
            resolved = urlsplit(urljoin(address, raw))
            if resolved.netloc not in ('odontoudec.online', 'www.odontoudec.online'):
                continue
            target = file_for(resolved.geturl())
            fragment = unquote(resolved.fragment)
            key = (target, fragment)
            if key in destinations:
                continue
            destinations.add(key)
            if not target.is_file():
                problems.append(f'Enlace local sin destino: {address} → {raw}')
            elif fragment and target.suffix == '.html' and fragment not in parsed(target, cache).ids:
                problems.append(f'Ancla sin destino: {address} → {raw}')
            elif fragment and target.suffix == '.svg':
                if target not in svg_ids:
                    svg_ids[target] = {element.get('id') for element in ElementTree.parse(target).iter()}
                if fragment not in svg_ids[target]:
                    problems.append(f'Ilustración sin destino: {address} → {raw}')
    if problems:
        raise SystemExit('\n'.join(problems))
    print(f'{len(expected)} páginas públicas y {len(destinations)} destinos internos válidos.')


if __name__ == '__main__':
    main()

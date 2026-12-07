<x-mail::message>
# {{ $title }}

**{{ $productionName }}** · {{ $songName }}

@if ($body)
{{ $body }}
@endif

<x-mail::button :url="$url">
Ver versión
</x-mail::button>
</x-mail::message>

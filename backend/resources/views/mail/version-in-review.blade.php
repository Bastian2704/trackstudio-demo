<x-mail::message>
# Hay una versión nueva de {{ $songName }}

**{{ $productionName }}** · Versión {{ $versionNumber }}@if ($label) · {{ $label }}@endif

@if ($description)
{{ $description }}
@endif

<x-mail::button :url="$url">
Revisar versión
</x-mail::button>
</x-mail::message>

<x-mail::message>
# {{ $title }}

**{{ $productionName }}**

@foreach ($lines as $line)
{{ $line }}

@endforeach
<x-mail::button :url="$url">
{{ $action }}
</x-mail::button>
</x-mail::message>

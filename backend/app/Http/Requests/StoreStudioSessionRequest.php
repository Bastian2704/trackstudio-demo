<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStudioSessionRequest extends FormRequest
{
    /** ISO 8601 con segundos y offset explícito; `Z` no cumple el formato. */
    public const DATE_FORMAT = 'date_format:Y-m-d\TH:i:sP';

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'production_id' => ['bail', 'required', 'uuid', Rule::exists('productions', 'id')->withoutTrashed()],
            'starts_at' => ['bail', 'required', self::DATE_FORMAT],
            'ends_at' => ['bail', 'required', self::DATE_FORMAT, 'after:starts_at'],
            'notes' => ['bail', 'nullable', 'string', 'max:2000'],
        ];
    }
}

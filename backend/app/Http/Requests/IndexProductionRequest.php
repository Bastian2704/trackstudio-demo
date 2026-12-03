<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class IndexProductionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * `per_page` lo usa el selector de producciones del formulario de sesiones.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}

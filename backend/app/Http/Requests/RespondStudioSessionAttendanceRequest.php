<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class RespondStudioSessionAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * `sin_responder` no se acepta: una respuesta no se retira, se cambia.
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'attendance' => ['bail', 'required', 'string', 'in:asistira,no_asistira'],
        ];
    }
}

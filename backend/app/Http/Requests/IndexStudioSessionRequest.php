<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

final class IndexStudioSessionRequest extends FormRequest
{
    private const MAX_DAYS = 62;

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'from' => ['bail', 'required', StoreStudioSessionRequest::DATE_FORMAT],
            'to' => [
                'bail',
                'required',
                StoreStudioSessionRequest::DATE_FORMAT,
                'after:from',
                function (string $attribute, mixed $value, Closure $fail): void {
                    $limite = CarbonImmutable::parse($this->string('from')->toString())->addDays(self::MAX_DAYS);

                    if (CarbonImmutable::parse((string) $value)->greaterThan($limite)) {
                        $fail('El rango no puede superar '.self::MAX_DAYS.' días.');
                    }
                },
            ],
        ];
    }
}
